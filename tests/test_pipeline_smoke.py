"""
End-to-end smoke test on SYNTHETIC satellites (no network, no real data).
Runs every stage in order inside a temp SPUTNIK_HOME and checks the outputs exist.
It verifies the plumbing, not the science.

    python tests/test_pipeline_smoke.py        (about 2-4 minutes)
"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import pandas as pd

REPO = Path(__file__).resolve().parents[1]
SRC = REPO / "src"
sys.path.insert(0, str(SRC))
import orbit_physics as op  # noqa: E402


def make_synthetic(raw_dir, n_leo=70, n_geo=16, n_meo=12, days=800, seed=3):
    rng = np.random.default_rng(seed)
    t0 = pd.Timestamp("2023-10-01")
    fams = [f"FAM{chr(65 + i)}" for i in range(26)]

    def write(nid, name, a_fn, inc, ecc, bstar=1e-4):
        rows = []
        for d in range(days):
            a = a_fn(d)
            for _ in range(rng.integers(1, 3)):
                aa = a + rng.normal(0, 0.04 * a / 7000)
                n = np.sqrt(op.MU / aa ** 3) * 86400 / (2 * np.pi)
                ep = t0 + pd.Timedelta(days=d, hours=float(rng.uniform(0, 24)))
                rows.append(dict(norad_id=nid, name=name, intl_designator="",
                                 datetime=ep.strftime("%Y-%m-%d %H:%M:%S"), inclination=inc(d) if callable(inc) else inc,
                                 raan=1, eccentricity=ecc, arg_perigee=80, mean_anomaly=0, mean_motion=n,
                                 first_derivative=0, bstar_drag=bstar, revolution_number=1))
        pd.DataFrame(rows).to_csv(os.path.join(raw_dir, f"{nid}.csv"), index=False)

    solar = lambda d: 1 + 0.6 * np.sin(d / 120.0)
    for k in range(n_leo):
        nid, a0, rate = 2000 + k, rng.uniform(6800, 7000), rng.uniform(0.01, 0.12)
        if k % 2 == 0:
            cum = np.cumsum([-rate * solar(d) for d in range(days)])
            write(nid, f"{fams[k % 26]} {nid}", lambda d, c=cum, a0=a0: a0 + c[d], 97.5, 0.001)
        else:
            per = 60 + int(rate * 100)
            write(nid, f"{fams[k % 26]} {nid}", lambda d, a0=a0, r=rate, p=per: a0 - r * 0.4 * (d % p), 97.5, 0.001)
    for k in range(n_geo):
        write(3000 + k, f"GEO{chr(65 + k % 6)} {3000 + k}", lambda d: 42164 + 0.3 * np.sin(d / 20.0),
              lambda d, s=rng.uniform(0, 0.0025): 0.05 + s * d, 0.0002)
    for k in range(n_meo):
        write(4000 + k, f"MEO{chr(65 + k % 4)} {4000 + k}", lambda d: 26560 + 0.1 * np.sin(d / 30.0), 55.0, 0.004)


def run(env, *args):
    r = subprocess.run([sys.executable, *map(str, args)], env=env, capture_output=True, text=True)
    tail = (r.stdout + r.stderr)[-1500:]
    assert r.returncode == 0, f"FAILED: {' '.join(map(str, args))}\n{tail}"
    return r.stdout


def test_pipeline_smoke():
    with tempfile.TemporaryDirectory() as tmp:
        home = Path(tmp)
        (home / "data" / "raw_gp").mkdir(parents=True)
        make_synthetic(home / "data" / "raw_gp")
        d = pd.date_range("2022-01-01", "2026-12-31")
        f = 130 + 60 * np.sin(np.arange(len(d)) / 600.0)
        pd.DataFrame({"DATE": d.strftime("%Y-%m-%d"), "AP_AVG": 8, "F10.7_OBS": f, "F10.7_DATA_TYPE": "OBS",
                      "F10.7_OBS_LAST81": pd.Series(f).rolling(81, min_periods=1).mean()}).to_csv(
            home / "data" / "SW-All.csv", index=False)
        env = dict(os.environ, SPUTNIK_HOME=str(home))

        out = run(env, SRC / "build_series.py")
        assert (home / "data/series/series_catalog.csv").exists() and "usable" in out
        run(env, SRC / "forecast_data.py")
        assert (home / "data/work/samples.pkl").exists()
        run(env, SRC / "eval_baselines.py")
        assert (home / "artifacts/baseline_selection.json").exists()
        run(env, SRC / "ml_residual_leo.py", "--ml_horizons", "7,14,30")
        assert (home / "artifacts/ml_gate.json").exists()
        run(env, SRC / "calibrate_conformal.py")
        conf = json.load(open(home / "artifacts/conformal.json"))
        assert len(conf["q"]) >= 20
        out = run(env, REPO / "tests/test_serving_parity.py")
        assert "PARITY OK" in out
        out = run(env, SRC / "eval_events.py", "--groups", "all", "--per_sat", "2")
        assert "INJECTION RECALL" in out
        run(env, SRC / "ingest_forecast.py", "--source", "series", "--max_sats", "12",
            "--out", home / "site_data")
        idx = json.load(open(home / "site_data/index.json"))
        assert len(idx) == 12
        sat = json.load(open(home / f"site_data/sat/{idx[0]['norad_id']}.json"))
        assert sat["status"] in ("ok", "unsupported") and "history" in sat
        out = run(env, SRC / "sputnik_cli.py", "--norad", idx[0]["norad_id"], "--offline")
        assert "regime=" in out

        # API layer (skipped if fastapi/httpx are not installed)
        try:
            from fastapi.testclient import TestClient
        except Exception:
            print("fastapi/httpx not installed - API check skipped")
            return
        os.environ["DATA_DIR"] = str(home / "site_data")
        sys.path.insert(0, str(REPO / "deploy"))
        import app as A
        c = TestClient(A.app)
        assert c.get("/health").json()["ok"]
        hits = c.get("/api/search", params={"q": ""}).json()
        assert len(hits) > 0
        assert c.get(f"/api/satellite/{hits[0]['norad_id']}").status_code == 200
        assert c.get("/api/satellite/abc").status_code == 400
        assert c.get("/api/satellite/99999999").status_code == 404
        assert c.get("/").status_code == 200


if __name__ == "__main__":
    test_pipeline_smoke()
    print("SMOKE TEST PASSED")
