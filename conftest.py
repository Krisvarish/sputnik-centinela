"""
Pytest configuration for Sputnik Centinela test suite.
Ensures src/ and deploy/ are always available on sys.path.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DEPLOY = ROOT / "deploy"

for p in (str(SRC), str(DEPLOY), str(ROOT)):
    if p not in sys.path:
        sys.path.insert(0, p)
