#!/usr/bin/env python3
"""
Catalog refresh utility for Sputnik Centinela.
Can be executed via cron or manually to fetch fresh public orbital data from CelesTrak.
Supports direct execution or enqueuing a background worker job.
"""
import argparse
import logging
import os
import sys
from pathlib import Path

# Add src and deploy to sys.path
REPO_ROOT = Path(__file__).resolve().parents[1]
for p in (REPO_ROOT / "src", REPO_ROOT / "deploy"):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from centinela.database import SessionLocal, Base, engine
from centinela.models.catalog import CatalogSatellite
from centinela.workers.queue import job_queue
from centinela.workers.handlers import handle_catalog_refresh
from centinela.services.catalog_service import catalog_service

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("refresh_catalog")


def main():
    parser = argparse.ArgumentParser(description="Refresh Sputnik Centinela public catalog")
    parser.add_argument("--norad", type=str, help="Specific NORAD ID to refresh")
    parser.add_argument("--limit", type=int, default=50, help="Number of satellites to refresh")
    parser.add_argument(
        "--enqueue",
        action="store_true",
        help="Enqueue as a background job instead of running immediately",
    )
    parser.add_argument(
        "--seed",
        action="store_true",
        help="Seed catalog from static files if database is empty",
    )
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if args.seed:
            logger.info("Checking and seeding catalog from precomputed files...")
            new_seeded = catalog_service.seed_from_static_files(db)
            total = db.query(CatalogSatellite).count()
            logger.info(f"Seeded {new_seeded} new satellites. Total catalog in database: {total} satellites.")
            return

        payload = {}
        if args.norad:
            payload["norad_id"] = args.norad
        if args.limit:
            payload["limit"] = args.limit

        if args.enqueue:
            job = job_queue.enqueue(db, job_type="catalog_refresh", payload=payload)
            logger.info(f"Enqueued catalog_refresh job: {job.id}")
        else:
            logger.info(f"Running direct catalog refresh (limit={args.limit}, norad={args.norad})...")
            res = handle_catalog_refresh(db, payload)
            logger.info(f"Refresh completed: {res}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
