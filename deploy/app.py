"""
Deploy entrypoint for Sputnik Centinela.
Mounts the modern modular application and retains backward-compatible constants.
"""
import os
import sys
from pathlib import Path

# Add src/ to sys.path
SRC_DIR = Path(__file__).resolve().parents[1] / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from centinela.config import settings
from centinela.app import create_app
from centinela.orbital.physics import mean_sma_km, classify_regime, tle_checksum

DATA_DIR = str(settings.DATA_DIR)

# Astrodynamics Constants (WGS-72) for direct imports
MU = 398600.8             # km^3 / s^2
RE = 6378.135             # km
J2 = 0.001082616
GEO_A = 42164.17

# Create and export FastAPI instance
app = create_app()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)
