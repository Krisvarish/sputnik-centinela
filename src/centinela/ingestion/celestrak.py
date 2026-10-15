"""
CelesTrak public orbital data ingestion connector.
Fetches current GP (General Perturbation) element sets and space weather data.
"""
import time
from typing import Any, Dict, List, Optional
import requests
from centinela.config import settings
from centinela.orbital.physics import parse_tle


class CelesTrakConnector:
    def __init__(
        self,
        base_url: Optional[str] = None,
        timeout: int = 15,
        max_retries: int = 3,
        backoff_seconds: float = 2.0,
    ):
        self.base_url = (base_url or settings.CELESTRAK_BASE_URL).rstrip("/")
        self.timeout = timeout
        self.max_retries = max_retries
        self.backoff_seconds = backoff_seconds
        self.session = requests.Session()

    def _get(self, endpoint: str, params: Optional[Dict[str, str]] = None) -> requests.Response:
        url = f"{self.base_url}/{endpoint.lstrip('/')}"
        last_error = None

        for attempt in range(self.max_retries):
            try:
                resp = self.session.get(url, params=params, timeout=self.timeout)
                if resp.status_code == 200:
                    return resp
                elif resp.status_code == 404:
                    return resp
                elif resp.status_code in (429, 500, 502, 503, 504):
                    time.sleep(self.backoff_seconds * (attempt + 1))
                    continue
                else:
                    resp.raise_for_status()
            except requests.RequestException as e:
                last_error = e
                time.sleep(self.backoff_seconds * (attempt + 1))

        if last_error:
            raise RuntimeError(f"CelesTrak request to {url} failed after {self.max_retries} attempts: {last_error}")
        raise RuntimeError(f"CelesTrak request to {url} failed with status {resp.status_code}")

    def fetch_gp_by_norad(self, norad_id: int) -> Optional[Dict[str, Any]]:
        """
        Fetch General Perturbation JSON for a single NORAD ID.
        Uses /NORAD/elements/gp.php?CATNR={norad_id}&FORMAT=JSON
        """
        try:
            resp = self._get("NORAD/elements/gp.php", params={"CATNR": str(norad_id), "FORMAT": "JSON"})
            if resp.status_code == 404:
                return None
            data = resp.json()
            if isinstance(data, list) and len(data) > 0:
                return data[0]
            elif isinstance(data, dict):
                return data
            return None
        except Exception:
            # Fallback to TLE format query if JSON fails
            return self.fetch_tle_by_norad(norad_id)

    def fetch_tle_by_norad(self, norad_id: int) -> Optional[Dict[str, Any]]:
        """
        Fetch standard 3-line or 2-line TLE for a NORAD ID.
        Uses /NORAD/elements/gp.php?CATNR={norad_id}&FORMAT=TLE
        """
        try:
            resp = self._get("NORAD/elements/gp.php", params={"CATNR": str(norad_id), "FORMAT": "TLE"})
            if resp.status_code != 200:
                return None
            lines = [l.strip() for l in resp.text.splitlines() if l.strip()]
            if len(lines) == 3:
                name, l1, l2 = lines[0], lines[1], lines[2]
            elif len(lines) == 2:
                name, l1, l2 = f"NORAD-{norad_id}", lines[0], lines[1]
            else:
                return None

            parsed = parse_tle(l1, l2, name)
            if parsed.get("valid"):
                return parsed
            return None
        except Exception:
            return None

    def fetch_group_gp(self, group: str = "active") -> List[Dict[str, Any]]:
        """
        Fetch GP records for a standard CelesTrak group (e.g. 'active', 'stations', 'visual').
        Uses /NORAD/elements/gp.php?GROUP={group}&FORMAT=JSON
        """
        resp = self._get("NORAD/elements/gp.php", params={"GROUP": group, "FORMAT": "JSON"})
        if resp.status_code == 200:
            data = resp.json()
            return data if isinstance(data, list) else [data]
        return []

    def fetch_space_weather_csv(self) -> str:
        """
        Fetch latest daily Space Weather F10.7 and geomagnetic indices.
        Uses /SpaceData/SW-All.csv
        """
        resp = self._get("SpaceData/SW-All.csv")
        resp.raise_for_status()
        return resp.text


celestrak_client = CelesTrakConnector()
