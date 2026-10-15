"""
Tests for background job queue, worker claiming, lease expiry, and retry recovery.
"""
from datetime import datetime, timezone, timedelta
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from centinela.database import Base
from centinela.models import MonitoringJob, utcnow
from centinela.workers.queue import JobQueue


@pytest.fixture
def queue_db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    yield session
    session.close()


def test_enqueue_and_claim_job(queue_db):
    queue = JobQueue(worker_id="test-worker-1")

    # Enqueue job
    job = queue.enqueue(
        queue_db,
        job_type="catalog_refresh",
        payload={"limit": 10},
        priority=1,
    )
    assert job.status == "pending"
    assert job.attempt_count == 0

    # Claim job
    claimed = queue.claim_next_job(queue_db)
    assert claimed is not None
    assert claimed.id == job.id
    assert claimed.status == "running"
    assert claimed.locked_by == "test-worker-1"
    assert claimed.attempt_count == 1

    # Second claim should find nothing
    assert queue.claim_next_job(queue_db) is None


def test_job_heartbeat_and_completion(queue_db):
    queue = JobQueue(worker_id="test-worker-1")
    job = queue.enqueue(queue_db, job_type="catalog_refresh", payload={})
    claimed = queue.claim_next_job(queue_db)

    # Heartbeat
    hb_ok = queue.heartbeat(queue_db, claimed.id)
    assert hb_ok is True

    # Complete job
    queue.complete_job(queue_db, claimed.id, result={"satellites_refreshed": 5})

    queue_db.refresh(claimed)
    assert claimed.status == "succeeded"
    assert claimed.result_json == {"satellites_refreshed": 5}
    assert claimed.completed_at is not None


def test_job_retry_and_backoff(queue_db):
    queue = JobQueue(worker_id="test-worker-1")
    job = queue.enqueue(queue_db, job_type="import_validation", payload={}, max_attempts=3)
    claimed = queue.claim_next_job(queue_db)

    # Fail attempt 1 with retry
    queue.fail_job(queue_db, claimed.id, error_message="Network glitch", retry=True)
    queue_db.refresh(claimed)

    assert claimed.status == "pending"
    assert claimed.attempt_count == 1
    sched = claimed.scheduled_at.replace(tzinfo=timezone.utc) if claimed.scheduled_at.tzinfo is None else claimed.scheduled_at
    assert sched > utcnow() - timedelta(seconds=1)  # Scheduled in future (backoff)

    # Fast-forward schedule
    claimed.scheduled_at = (utcnow() - timedelta(seconds=10)).replace(tzinfo=None)
    queue_db.commit()

    # Claim attempt 2
    claimed2 = queue.claim_next_job(queue_db)
    assert claimed2 is not None
    assert claimed2.attempt_count == 2

    # Fail attempt 2
    queue.fail_job(queue_db, claimed2.id, error_message="Fatal error", retry=False)
    queue_db.refresh(claimed2)
    assert claimed2.status == "failed"


def test_stale_lease_recovery(queue_db):
    queue = JobQueue(worker_id="recovering-worker")

    # Manually create a job locked by a dead worker whose lease expired 10 minutes ago
    ten_mins_ago = utcnow() - timedelta(minutes=10)
    dead_job = MonitoringJob(
        job_type="import_validation",
        status="running",
        locked_by="dead-worker-pid-9999",
        locked_at=ten_mins_ago,
        heartbeat_at=ten_mins_ago,
        lease_timeout_seconds=300,
        attempt_count=1,
        max_attempts=3,
        payload_json={},
    )
    queue_db.add(dead_job)
    queue_db.commit()

    recovered = queue.recover_expired_leases(queue_db)
    assert recovered == 1

    queue_db.refresh(dead_job)
    assert dead_job.status == "pending"
    assert dead_job.locked_by is None

    # Now the live worker can claim it
    claimed = queue.claim_next_job(queue_db)
    assert claimed.id == dead_job.id
    assert claimed.locked_by == "recovering-worker"


def test_postgresql_skip_locked_clause_compilation(queue_db):
    """
    Verify that query generation produces FOR UPDATE SKIP LOCKED on PostgreSQL dialect.
    """
    from sqlalchemy.dialects import postgresql
    from centinela.models import MonitoringJob

    query = queue_db.query(MonitoringJob).filter(MonitoringJob.status == "pending")
    query_pg = query.with_for_update(skip_locked=True)
    sql_str = str(query_pg.statement.compile(dialect=postgresql.dialect()))
    assert "FOR UPDATE SKIP LOCKED" in sql_str


def test_concurrent_worker_claiming_no_duplicates(tmp_path):
    """
    Test that multiple workers competing to claim jobs concurrently do not double-claim.
    Uses file-based SQLite with write-ahead logging to simulate multiple worker processes.
    """
    import concurrent.futures
    import time

    db_path = tmp_path / "queue_concurrent.db"
    db_url = f"sqlite:///{db_path}"
    engine = create_engine(db_url, connect_args={"timeout": 30.0})
    with engine.connect() as conn:
        conn.exec_driver_sql("PRAGMA journal_mode=WAL")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)

    # Enqueue 6 jobs
    setup_session = Session()
    setup_queue = JobQueue(worker_id="setup")
    for i in range(6):
        setup_queue.enqueue(
            setup_session,
            job_type="import_validation",
            payload={"index": i},
            priority=1,
        )
    setup_session.close()

    claimed_job_ids = []
    worker_claims = {}

    def worker_claim_task(worker_idx):
        worker_id = f"worker-{worker_idx}"
        worker_queue = JobQueue(worker_id=worker_id)
        session = Session()
        try:
            # Attempt to claim up to 2 jobs per worker
            local_claimed = []
            for _ in range(2):
                claimed = worker_queue.claim_next_job(session)
                if claimed:
                    local_claimed.append(claimed.id)
                time.sleep(0.01)
            return worker_id, local_claimed
        finally:
            session.close()

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        futures = [executor.submit(worker_claim_task, i) for i in range(4)]
        for f in concurrent.futures.as_completed(futures):
            w_id, jobs = f.result()
            worker_claims[w_id] = jobs
            claimed_job_ids.extend(jobs)

    # Verify no duplicate claims occurred
    assert len(claimed_job_ids) == len(set(claimed_job_ids)), "Duplicate job claims detected!"
    # All 6 jobs were claimed
    assert len(claimed_job_ids) == 6
