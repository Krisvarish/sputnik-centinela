"""
Space-Track optional data connector.
Supports authenticated gp and gp_history queries with rate limiting.
"""
import time
from typing import Any, Dict, List, Optional
import requests
from centinela.config import settings

BASE_URL = "https://www.space-track.org"


class SpaceTrackConnector:
    def __init__(
        self,
        user: Optional[str] = None,
        password: Optional[str] = None,
        min_interval_seconds: float = 13.0,
    ):
        self.user = user or settings.SPACETRACK_USER
        self.password = password or settings.SPACETRACK_PASS
        self.min_interval = min_interval_seconds
        self.session = requests.Session()
        self._last_request_time = 0.0
        self._logged_in = False

    def is_configured(self) -> bool:
        """Check if valid credentials are provided."""
        return bool(self.user and self.password)

    def login(self) -> bool:
        """Authenticate session with Space-Track."""
        if not self.is_configured():
            raise RuntimeError("Space-Track credentials not configured (SPACETRACK_USER / SPACETRACK_PASS)")

        resp = self.session.post(
            f"{BASE_URL}/ajaxauth/login",
            data={"identity": self.user, "password": self.password},
            timeout=30,
        )
        resp.raise_for_status()
        if "Login Failed" in resp.text:
            raise RuntimeError("Space-Track login failed: invalid credentials")

        self._logged_in = True
        return True

    def query(self, path: str, retries: int = 3) -> List[Dict[str, Any]]:
        """Polite rate-limited JSON query."""
        if not self._logged_in:
            self.login()

        url = f"{BASE_URL}/{path.lstrip('/')}"
        for attempt in range(retries):
            elapsed = time.time() - self._last_request_time
            if elapsed < self.min_interval:
                time.sleep(self.min_interval - elapsed)
            self._last_request_time = time.time()

            resp = self.session.get(url, timeout=60)
            if resp.status_code == 200:
                return resp.json()
            elif resp.status_code == 429:
                time.sleep(30 * (attempt + 1))
                continue
            elif resp.status_code in (401, 403):
                self.login()
                continue
            resp.raise_for_status()

        raise RuntimeError(f"Space-Track query to {path} failed after {retries} retries")

    def fetch_history(self, norad_id: int, days: int = 60) -> List[Dict[str, Any]]:
        """Fetch historical GP records for a NORAD satellite ID."""
        predicates = (
            "NORAD_CAT_ID,OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,"
            "INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,BSTAR,"
            "MEAN_MOTION_DOT,REV_AT_EPOCH"
        )
        path = (
            f"basicspacedata/query/class/gp_history/NORAD_CAT_ID/{norad_id}/"
            f"EPOCH/%3Enow-{days}/orderby/EPOCH asc/predicates/{predicates}/format/json"
        )
        return self.query(path)


spacetrack_client = SpaceTrackConnector()
