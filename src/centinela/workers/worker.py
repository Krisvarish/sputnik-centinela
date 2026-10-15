"""
Background worker process runner for Sputnik Centinela.
Polls the PostgreSQL-backed queue, claims jobs atomically, executes handlers, and handles retries.
"""
import logging
import signal
import sys
import time
from typing import Optional

from centinela.config import settings
from centinela.database import SessionLocal
from centinela.workers.queue import job_queue
from centinela.workers.handlers import JOB_HANDLERS

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("centinela.worker")


class CentinelaWorker:
    def __init__(self):
        self.running = True
        self.worker_id = settings.WORKER_ID
        self.poll_interval = settings.WORKER_POLL_INTERVAL_SECONDS

        # Register graceful shutdown signals
        signal.signal(signal.SIGINT, self._handle_exit)
        signal.signal(signal.SIGTERM, self._handle_exit)

    def _handle_exit(self, signum, frame):
        logger.info(f"Worker received shutdown signal ({signum}). Finishing current task...")
        self.running = False

    def run_once(self) -> bool:
        """
        Process a single job if available. Returns True if a job was processed.
        """
        db = SessionLocal()
        try:
            # First, recover any expired leases from dead workers
            job_queue.recover_expired_leases(db)

            # Claim next ready job
            job = job_queue.claim_next_job(db)
            if not job:
                return False

            logger.info(f"Claimed job {job.id} (type: {job.job_type}, attempt: {job.attempt_count})")

            handler = JOB_HANDLERS.get(job.job_type)
            if not handler:
                err_msg = f"No handler registered for job type: {job.job_type}"
                logger.error(err_msg)
                job_queue.fail_job(db, job.id, err_msg, retry=False)
                return True

            try:
                # Execute the job handler
                result = handler(db, job.payload_json)
                job_queue.complete_job(db, job.id, result or {})
                logger.info(f"Completed job {job.id} successfully")
            except Exception as ex:
                logger.exception(f"Error executing job {job.id}: {ex}")
                job_queue.fail_job(db, job.id, str(ex), retry=True)

            return True
        finally:
            db.close()

    def start(self):
        """Main polling loop."""
        logger.info(f"Centinela background worker started. ID: {self.worker_id}")
        while self.running:
            try:
                processed = self.run_once()
                if not processed:
                    time.sleep(self.poll_interval)
            except Exception as e:
                logger.exception(f"Unhandled worker loop exception: {e}")
                time.sleep(self.poll_interval)

        logger.info("Centinela worker stopped cleanly.")


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Centinela Background Worker")
    parser.add_argument("--once", action="store_true", help="Process available jobs once and exit")
    args = parser.parse_args()

    worker = CentinelaWorker()
    if args.once:
        logger.info(f"Centinela worker running in single-pass mode. ID: {worker.worker_id}")
        count = 0
        while worker.run_once():
            count += 1
        logger.info(f"Single-pass run completed. Processed {count} jobs.")
    else:
        worker.start()


if __name__ == "__main__":
    main()
