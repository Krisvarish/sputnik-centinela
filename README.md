# Sputnik Centinela

Orbit-change event detection and short-range orbit forecasts for ~400 satellites, built from public element
sets (Space-Track GP). *Sputnik* = satellite (Russian), *centinela* = sentinel (Spanish).

> **Not for operational or safety-critical use.** Element sets are noisy and irregular; see Limitations.

Public element sets &rarr; clean physical daily series &rarr; **physics baselines + one gated ML correction**
&rarr; **conformal intervals** &rarr; **orbit-change event detector** &rarr; precomputed JSON &rarr; small FastAPI app.

## What it shows
For each tracked satellite: mean-altitude history, +1 / +7 / +14 / +30-day forecasts of semi-major axis and
inclination with approximate 90% intervals, and detected orbit-change events (raises, lowerings,
inclination changes) with an approximate delta-v. Data age and staleness are shown explicitly.

## Design decisions (and why)
* **Physical units, not pooled scaling.** The first version standardised all satellites together; a GEO satellite's
  real daily change was invisible next to the pooled spread, so the LSTM forecaster produced noise (300-3000x worse
  than "nothing changes" on mean motion). v3 works in km / degrees with per-regime targets.
* **Persistence is the default.** A candidate (14- or 30-day robust trend, drag-style decay fit) replaces it only
  if its validation skill has a 99% satellite-cluster-bootstrap CI above zero and there are >= 12 validation
  satellites. The 1-day horizon is persistence by policy (a val-selected trend lost on a fresh split).
* **ML only where it earns it.** LEO altitude, +7 d only: a gradient-boosted correction of the baseline's error
  (features: recent slopes, B*, trailing observed F10.7/Ap). It had to pass a validation gate, an independent
  confirmation on held-out satellites, and a fresh-split check.
* **Leakage control.** Satellites are split by family (all STARLINKs together) *and* by time with a 31-day embargo.
* **Intervals.** Split-conformal per regime / target / horizon, calibrated on held-out satellites; coverage is
  *measured* on test satellites. The ML-corrected cell is calibrated on the baseline's errors (calibrating on the
  ML residuals under-covered: 0.74).
* **Events, not "anomalies".** A burn is normal behaviour. The detector flags persistent steps in semi-major axis /
  inclination beyond a robust, satellite-specific drift+noise model and rejects non-persistent spikes.

## Results (held-out test satellites, fresh split, seed 1)
| Case | Result |
|---|---|
| LEO altitude vs persistence | +7 d 41% (CI 10-61), +14 d 58% (35-73), +30 d 68% (45-79); 30-day MAE 0.46 km vs 1.43 km |
| LEO altitude +7 d with ML | MAE 0.204 &rarr; 0.148 km (-28%, CI 11-38%) |
| GEO inclination | +14 d 62% (24-89), +30 d 72% (38-91) vs persistence (secular drift) |
| GEO altitude, MEO, LEO inclination | nothing beat persistence - shipped as persistence |
| Event detection (injected burns) | 100% recall from 0.25 m/s in all regimes; 95% on GEO at 0.1 m/s; 0% at &le; 0.05 m/s |

Interval coverage (target 0.90): LEO altitude 0.85 / 0.93 / 0.92 / 0.91 (+1/7/14/30 d); GEO altitude 0.83-0.97;
GEO inclination 0.85-0.90; LEO inclination 0.94-0.98 (wide); MEO 0.97-1.00 (wide). Coverage is marginal across the
fleet: roughly 70-95% of individual satellites are covered at least 80% of the time, depending on the case.
The first split gave the same qualitative picture (LEO 47/63/70%, ML +30%). Full tables: `results/`.

## Limitations
* TLE noise limits everything; burns below ~0.1-0.25 m/s are invisible; events appear only when the next element
  set is published, so each event reports the window in which the burn happened.
* A maneuver inside a forecast window degrades that forecast.
* GEO/MEO altitude forecasts are persistence (station-keeping holds them); their intervals are wide.
* The event *rate* on real data (GEO ~26, LEO ~4, MEO ~0.6 per 1000 satellite-days) mixes real maneuvers with
  false alarms because there are no labels. Only the injection recall is a verified claim.
* Space weather beyond the last observed day is not forecast.
* Check the Space-Track user agreement before publishing derived data.

## Repository layout
```
src/         pipeline modules (run from the repo root:  python src/<script>.py)
artifacts/   shipped model files: baseline_selection.json, ml_gate.json, ml_leo_a_h7.joblib, conformal.json, model_meta.json
results/     evaluation tables
config/      catalog_plan.csv  (which satellites the nightly job tracks)
deploy/      app.py, static/index.html, Dockerfile, data/ (precomputed JSON served by the app)
tests/       unit tests, serving-parity test, end-to-end smoke test (synthetic data)
data/        git-ignored: raw downloads and intermediates
```

## Quick start
```bash
pip install -r requirements-ingest.txt
python tests/test_data_layer.py                    # physics + cleaning unit tests
python tests/test_pipeline_smoke.py                # whole pipeline on synthetic satellites (~2 min)

# look up one satellite
export SPACETRACK_USER=... SPACETRACK_PASS=...
python src/sputnik_cli.py --norad 25994            # live; add --offline to use data/series

# run the site locally (serves deploy/data)
pip install -r deploy/requirements.txt
cd deploy && uvicorn app:app --port 7860
```

## Reproduce the model
```bash
python src/spacetrack_data.py plan --leo 250 --meo 60 --geo 120   # choose satellites (writes config/catalog_plan.csv)
python src/spacetrack_data.py fetch --days 1095                   # resumable, rate-limited (~1.6 h)
python src/build_series.py                                        # clean daily physical series
curl -o data/SW-All.csv https://celestrak.org/SpaceData/SW-All.csv
python src/forecast_data.py --seed 1                              # leakage-safe sample table
python src/eval_baselines.py                                      # gate 1: baselines vs persistence
python src/ml_residual_leo.py --ml_horizons 7                     # gate 2: ML correction
python src/calibrate_conformal.py                                 # intervals + measured coverage
python tests/test_serving_parity.py                               # serving == training, exactly
python src/eval_events.py                                         # event-detector recall
```
Shipped artifacts come from `--seed 1`. **scikit-learn is pinned** (`requirements-ingest.txt`) because the ML
artifact is a pickle; retrain and re-export if you change the version.

## Deploy
* **Nightly job** (`.github/workflows/daily.yml`): fetches the last 75 days per tracked satellite, forecasts,
  detects events, and commits `deploy/data/`. Needs repository secrets `SPACETRACK_USER`, `SPACETRACK_PASS`.
* **App** (Hugging Face Docker Space): push the contents of `deploy/`. Set the Space variable `DATA_BASE_URL` to
  `https://raw.githubusercontent.com/<you>/<repo>/main/deploy/data` so it picks up the nightly refresh without a
  rebuild. The app serves precomputed JSON only: no credentials, no live upstream calls.

## License
MIT - see `LICENSE`.
