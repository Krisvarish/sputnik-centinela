"""Central locations. Override the repo root with env SPUTNIK_HOME (used by the smoke test)."""
import os
from pathlib import Path

ROOT = Path(os.environ.get("SPUTNIK_HOME", Path(__file__).resolve().parents[1]))
DATA = ROOT / "data"                  # git-ignored: raw downloads + intermediate tables
RAW_GP = DATA / "raw_gp"              # Space-Track gp_history downloads
RAW_LEGACY = DATA / "raw_legacy"      # optional extra raw CSVs (same columns)
SERIES = DATA / "series"              # cleaned daily physical series
WORK = DATA / "work"                  # sample tables
ART = ROOT / "artifacts"              # shipped model files (committed)
RESULTS = ROOT / "results"            # evaluation tables (committed)
CONFIG = ROOT / "config"              # catalog_plan.csv
DEPLOY_DATA = ROOT / "deploy" / "data"
