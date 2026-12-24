# Sputnik Centinela

**Physics-grounded satellite trajectory forecasting, split-conformal uncertainty calibration, SGP4/SDP4 orbital propagation, and maneuver intelligence.**

*Sputnik* (satellite, Russian) · *Centinela* (sentinel, Spanish)

**Live Demo:** [https://sputnik-centinela-web.onrender.com](https://sputnik-centinela-web.onrender.com) *(hosted on Render's free tier ~ initial load may take a moment to wake)*

> **Not for operational or safety-critical use.** Public Two-Line Element / General Perturbations (TLE/GP) sets are noisy and updated irregularly. Approximations and uncertainty bounds are explicitly calibrated; this platform is not certified for collision avoidance or flight-safety operations.

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Scientific Methodology & Benchmarks](#scientific-methodology--benchmarks)
- [Web Platform & Interactive Routes](#web-platform--interactive-routes)
- [API Overview](#api-overview)
- [Security, Authentication & Multi-Tenancy](#security-authentication--multi-tenancy)
- [Repository Layout](#repository-layout)
- [Local Setup & Running](#local-setup--running)
- [Testing & Verification](#testing--verification)
- [Reproducing the Scientific Pipeline](#reproducing-the-scientific-pipeline)
- [Deployment](#deployment)
- [Limitations](#limitations)
- [License & Author](#license--author)

---

## Overview

Sputnik Centinela monitors **445 public Earth-orbiting spacecraft** across **LEO (256)**, **MEO (64)**, and **GEO (125)** regimes using Space-Track / CelesTrak GP element sets, while also supporting private spacecraft fleets and multi-tenant organizations.

Core capabilities:

- **Physical Trajectory Forecasting**: Forecasts semi-major axis (`a_km`) and inclination (`inc_deg`) at `+1`, `+7`, `+14`, and `+30` day horizons using gated physics baselines and a strictly gated machine-learning residual correction (applied only to LEO altitude at `+7d`).
- **Split-Conformal Uncertainty Intervals**: Distribution-free ~90% marginal coverage bounds calibrated per `(regime, target, horizon)` on held-out satellites.
- **Maneuver & Orbit-Change Detection**: Persistent-step MAD detector over cleaned daily series that separates genuine raises, lowerings, and inclination burns (`Δa`, `Δi`, non-negative `Δv` in m/s) from single-epoch TLE spikes.
- **Live SGP4/SDP4 Propagation**: CCSDS GP/OMM normalization and Keplerian synthesis (`sgp4==2.27`, WGS-72) returning timestamped TEME and PEF/ITRF state vectors, geodetic latitude/longitude/altitude, element freshness indicators, and full-orbit arc samples.
- **Modern Full-Stack Web Platform**: React 18 + TypeScript + Vite SPA served seamlessly from FastAPI with clean `BrowserRouter` URLs, interactive 2D/3D orbital visualizers, and a multi-tenant Mission Workspace.

---

## Architecture

```mermaid
flowchart LR
    UI["React + TypeScript SPA<br/>(BrowserRouter, Lenis, GSAP, Canvas)"] --> API["FastAPI Gateway<br/>(/api/v1, /api, SPA Fallback)"]
    API --> SCI["Forecasting & Event Engine<br/>(Physics Baselines + ML Gate + Conformal)"]
    API --> SGP4["SGP4/SDP4 Propagator<br/>(OMM Normalizer, TEME / PEF-ITRF)"]
    API --> AUTH["Supabase Auth JWT<br/>(JWKS ES256/RS256 & HS256 + RBAC)"]
    API --> DB["SQLAlchemy 2.x + Alembic<br/>(PostgreSQL / SQLite)"]
    API --> STORE["Storage Service<br/>(Supabase Private Bucket / Local)"]
    DB <--> WORKER["Optional Background Worker<br/>(FOR UPDATE SKIP LOCKED Queue)"]
```

- **FastAPI as Sole Authoritative Gateway**: The frontend communicates exclusively with FastAPI endpoints; direct database PostgREST access is locked down via deny-by-default Row-Level Security (`deploy/supabase_rls_v2.sql`).
- **Persistence with Static Fallback**: Public catalog metadata, historical elements, forecasts, and detected events seed automatically into the configured database from `deploy/data/` and serve transparently on SQLite (local/CI) or Supabase PostgreSQL (production).

---

## Scientific Methodology & Benchmarks

### Design Principles

1. **Physical units, never pooled scaling**: Earlier pooled neural experiments standardized all satellites together, burying GEO station-keeping shifts beneath LEO drag variance (producing errors 300–3000× worse than persistence). Version 3 operates in physical `km` and `deg` per orbital regime.
2. **Persistence by default**: Candidate physics trends (`ts14`, `ts30` robust trend, drag-style decay fit) replace persistence only when validation skill achieves a **99% satellite-cluster-bootstrap CI above zero** with at least 12 validation satellites. The `+1d` horizon uses persistence by policy.
3. **ML only where it earns it**: A gradient-boosted residual model (`artifacts/ml_leo_a_h7.joblib`) ships **strictly for LEO altitude at `+7d`**, using recent slopes, `B*`, and trailing observed `F10.7`/`Ap` space-weather indices (`data/SW-All.csv`). If space-weather data is unavailable at runtime, the forecaster skips ML correction gracefully and falls back to the `ts30` physics baseline.
4. **Leakage control**: Satellites are split by constellation/family (e.g., all `STARLINK`s together) and by time with a **31-day embargo** (`404` satellites, 60/15/10/15 satellite groups, test window = last ~120 origin days).
5. **Conformal calibration**: Split-conformal intervals are calibrated on held-out trajectories. For the ML-corrected cell (`LEO a_km +7d`), intervals are calibrated on baseline errors to preserve empirical coverage.

### Empirical Results (Held-Out Test Satellites, Fresh Split, Seed 1)

| Benchmark Case | Outcome |
|---|---|
| **LEO altitude vs. persistence** | `+7d` 41% `[10, 61]` · `+14d` 58% `[35, 73]` · `+30d` 68% `[45, 79]` (30-day MAE `0.46 km` vs `1.43 km`) |
| **LEO altitude `+7d` with ML** | MAE `0.204 → 0.148 km` (`-28%`, 95% CI `11–38%`) |
| **GEO inclination vs. persistence** | `+7d` 47% `[-1, 83]` · `+14d` 62% `[24, 89]` · `+30d` 72% `[38, 91]` |
| **GEO altitude, MEO, LEO inclination** | No method beat persistence — shipped as persistence |
| **Injected burn detection recall** | `100%` from `0.25 m/s` (all regimes); `95%` on GEO at `0.10 m/s`; `0%` at `≤ 0.05 m/s` |

**Measured 90% conformal interval coverage**:
- **LEO altitude**: `0.85` (`+1d`) / `0.93` (`+7d`) / `0.92` (`+14d`) / `0.91` (`+30d`)
- **GEO altitude**: `0.83–0.97`
- **GEO inclination**: `0.85–0.90`
- **LEO inclination**: `0.94–0.98` (wide)
- **MEO**: `0.97–1.00` (wide)

Full baseline evaluation tables are stored in `results/baseline_results.csv`, and model metadata in `artifacts/model_meta.json` and `deploy/data/meta.json`.

---

## Web Platform & Interactive Routes

The React SPA uses `BrowserRouter` for clean, hash-free URLs served directly by FastAPI (with an SPA history fallback that preserves `404` responses for unknown `/api/*` and `/static/*` paths):

| Route | View | Description |
|---|---|---|
| `/` | Landing Overview | Cinematic aerospace hero with live telemetry metrics, interactive 3D dossier explorer, custom spacecraft commissioning blueprint, and mission operations preview |
| `/catalog` | Satellite Catalogue | Debounced, race-safe search across all 445 spacecraft (`NORAD ID`, name), regime/operator/event filters, sorting, and pagination |
| `/satellite/:id` | Spacecraft Dossier | Live SGP4/SDP4 orbital orientation canvas, TEME/ITRF state vectors, element freshness status, historical Brouwer trajectory charts, conformal forecast intervals, maneuvers, and provenance |
| `/events` | Public Maneuver Atlas | Global maneuver feed filterable by regime, burn kind (`orbit raise`, `lowering`, `inclination`), and search query with expandable step details |
| `/science` | Science Monograph | Interactive six-stage methodology walkthrough with Lenis smooth scroll and a live WGS-72 TLE validator |
| `/signin`, `/signup`, `/auth/callback` | Authentication | Supabase Auth sign-in, registration, and session callback flows |
| `/workspace/*` | Mission Workspace | Collapsible sidebar workspace covering `overview`, `fleet` (local watchlist when signed out, synced DB watchlist when signed in), `spacecraft`, `events`, `operations`, and `settings` |

---

## API Overview

Interactive OpenAPI documentation is available locally at `/docs` and `/redoc`.

### Health, Probes & Public Configuration
- `GET /health` — Fast in-memory liveness probe (`ok`, version, `data_dir` check)
- `GET /ready` — Readiness probe checking database connectivity, storage writability, and forecaster initialization
- `GET /api/v1/config/public` (and `GET /api/config`) — Safe client-side Supabase URL/publishable key and runtime flags (never exposes secrets or DB credentials)

### Public Catalog, Satellites & Events (`/api/v1` + Legacy `/api`)
- `GET /api/v1/catalog/satellites` (`GET /api/search`) — Filter by `q`, `regime`, `has_events`, `status`, `sort_by`, `sort_dir`, `limit` (`0` for all), `offset`
- `GET /api/v1/catalog/satellites/{id}` — Public catalog detail
- `GET /api/v1/catalog/stats` & `GET /api/v1/catalog/meta` (`GET /api/stats`, `/api/meta`) — Fleet totals, regime counts, and model evaluation summary
- `GET /api/v1/satellites/{id}` (`GET /api/satellite/{norad_id}`) — Full satellite record (supports public NORAD IDs and authorized private spacecraft UUIDs)
- `GET /api/v1/satellites/{id}/history` — Historical physical elements (`a_km`, `inc_deg`, `date`)
- `GET /api/v1/satellites/{id}/forecasts` — Multi-horizon conformal forecasts
- `GET /api/v1/satellites/{id}/anomalies` — Detected orbit-change maneuvers
- `GET /api/v1/satellites/{id}/state` — Timestamped SGP4/SDP4 state vector (`TEME` & `PEF/ITRF`) and geodetic coordinates
- `GET /api/v1/satellites/{id}/trajectory` — Propagated orbital arc samples (`30–720` samples)
- `GET /api/v1/events` (`GET /api/events`) — Public maneuver feed
- `POST /api/validate_tle` — Live two-line element checksum and WGS-72 orbital element validator

### Authenticated Multi-Tenant Workspace (`/api/v1`)
- `POST /api/v1/organizations`, `GET /api/v1/organizations`, `GET /api/v1/organizations/{id}`, `GET/POST /api/v1/organizations/{id}/members`
- `POST/GET /api/v1/spacecraft`, `GET/PATCH/DELETE /api/v1/spacecraft/{id}`, `POST /api/v1/spacecraft/{id}/imports` (returns `503` when `WORKER_ENABLED=false`)
- `GET/POST /api/v1/fleet`, `DELETE /api/v1/fleet/{item_id}`, `GET /api/v1/fleet/export`
- `GET /api/v1/events/{id}`, `PATCH /api/v1/events/{id}`, `POST /api/v1/events/{id}/acknowledge`
- `GET /api/v1/imports/{id}`, `GET /api/v1/imports/{id}/validation`, `POST /api/v1/imports/{id}/cancel`
- `GET /api/v1/monitoring/jobs/{id}`, `GET /api/v1/monitoring/spacecraft/{spacecraft_id}/jobs`
- `GET /api/v1/storage/download?key=...` — Tenant-verified private file download with traversal checks

---

## Security, Authentication & Multi-Tenancy

- **JWT Verification (`src/centinela/auth/jwt.py`)**: Enforces the configured `SUPABASE_JWT_ALGORITHM` against the token header (preventing `alg=none` and algorithm confusion), checks `exp`, `sub`, `aud`, and optional `iss`, and supports:
  1. **Asymmetric JWKS** (`SUPABASE_USE_JWKS=true`, `ES256`/`RS256` with cached `PyJWKClient` and required `kid`)
  2. **Asymmetric Static PEM Public Key** (`SUPABASE_JWT_PUBLIC_KEY`)
  3. **Symmetric Shared Secret** (`HS256`, rejecting placeholder secrets when `ENVIRONMENT=production`)
- **Role-Based Access Control & Tenant Isolation (`src/centinela/auth/dependencies.py`)**:
  - Organization role hierarchy: `viewer < operator < owner`.
  - Cross-tenant spacecraft, import, storage, and private event lookups return `404` or `403` to prevent cross-tenant access and ID enumeration.
  - Public catalog anomaly events (`spacecraft_id=None`) are strictly read-only (`403` on `PATCH`/`acknowledge`).
- **Invited Member Reconciliation**: Inviting an unregistered email creates an `invited_placeholder` profile that atomically migrates its memberships, fleet items, and records to the user's real Supabase `sub` UUID upon first authenticated login.
- **Database Hardening (`deploy/supabase_rls_v2.sql`)**: Enables RLS across all application tables and `alembic_version`, revokes `anon`/`authenticated` table privileges, and restricts access exclusively to the FastAPI backend role.

---

## Repository Layout

```text
.
├── alembic/                  # Alembic migration scripts (initial schema 8c3d6d41b363)
├── alembic.ini               # Alembic configuration (URL injected via centinela.config)
├── artifacts/                # Shipped ML & statistical artifacts (baseline_selection, ml_gate, ml_leo_a_h7.joblib, conformal, model_meta)
├── config/                   # Tracked catalog plan (catalog_plan.csv)
├── conftest.py               # Pytest environment & SQLite isolation fixtures
├── deploy/
│   ├── app.py                # FastAPI deployment entrypoint (uvicorn deploy.app:app)
│   ├── data/                 # Precomputed public catalog JSON (index.json, meta.json, sat/*.json)
│   ├── Dockerfile            # Multi-stage Node 20 + Python 3.11 production container
│   ├── requirements.txt      # Delegates to root requirements.txt
│   ├── static/               # Compiled Vite frontend bundle served at / and /static
│   └── supabase_rls_v2.sql   # Idempotent deny-by-default PostgreSQL RLS script
├── frontend/
│   ├── src/
│   │   ├── components/       # Headers, footers, sidebar, 2D/3D visualizers, charts, UI primitives
│   │   ├── context/          # AuthContext (Supabase) and FleetContext (API + localStorage fallback)
│   │   ├── hooks/            # useLenisScroll, useScrollReveal
│   │   ├── pages/            # Public pages, Auth pages, and Workspace pages
│   │   ├── services/         # API client, runtime config loader, Supabase client
│   │   ├── tests/            # Vitest + React Testing Library suites
│   │   └── tokens/           # Editorial aerospace design tokens
│   ├── package.json
│   └── vite.config.ts
├── results/                  # Baseline evaluation CSV tables (baseline_results.csv)
├── scripts/
│   └── refresh_catalog.py    # Catalog database seeding & refresh helper
├── src/
│   ├── centinela/            # Production modular backend (api, auth, forecasting, ingestion, models, monitoring, orbital, schemas, services, workers)
│   └── *.py                  # Scientific training, ingestion, evaluation & CLI scripts
├── tests/                    # Pytest unit, API, auth, tenant-isolation, SGP4, smoke & worker suites
├── .env.example              # Environment variable template
├── .github/workflows/        # CI (ci.yml), CD to Render (deploy.yml), manual catalog refresh (daily.yml)
├── render.yaml               # Render Free Tier blueprint (single web service, WORKER_ENABLED=false)
├── render.paid.yaml          # Render Paid multi-service blueprint (web + worker + daily cron)
├── requirements.txt          # Application & runtime dependencies
└── requirements-ingest.txt   # Scientific pipeline & model training dependencies (pins scikit-learn==1.9.1)
```

---

## Local Setup & Running

### 1. Python Backend & Database

```bash
# Create/activate a virtual environment (Python 3.11+ recommended)
python -m venv .venv
source .venv/bin/activate

# Install backend dependencies
pip install -r requirements.txt

# Configure environment (defaults to local SQLite sputnik.db if omitted)
cp .env.example .env

# Run database migrations
PYTHONPATH=src:deploy alembic upgrade head

# (Optional) Seed the public catalog explicitly (also seeds automatically on startup)
PYTHONPATH=src:deploy python scripts/refresh_catalog.py --seed

# Start FastAPI serving both API and built frontend from deploy/static/
uvicorn deploy.app:app --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000** (and **http://127.0.0.1:8000/docs** for Swagger UI).

### 2. Frontend Development (Optional Hot Reload)

```bash
cd frontend
npm install

# Start Vite dev server on :5173 (proxies /api, /health, /ready to :8000)
npm run dev

# Or build production assets directly into ../deploy/static/
npm run build
```

### 3. Background Worker (Optional)

When `WORKER_ENABLED=true` and `DATABASE_URL` is shared with the API:

```bash
PYTHONPATH=src:deploy python -m centinela.workers.worker
```

### 4. Docker Build & Run

```bash
docker build -f deploy/Dockerfile -t sputnik-centinela .
docker run --rm -p 7860:7860 --env-file .env sputnik-centinela
```

---

## Testing & Verification

### Backend Tests

```bash
# Full backend suite (unit, API v1, legacy API, JWT/JWKS auth, tenant isolation, SGP4 Vallado vectors, worker queue, smoke pipeline)
.venv/bin/pytest -v
```

> Note: `tests/test_postgresql_integration.py` (4 tests) skips automatically unless targeting a PostgreSQL instance, while the remaining **92 tests** run against SQLite.

### Frontend Typecheck & Tests

```bash
npm --prefix frontend run typecheck
npm --prefix frontend test
```

- Covers **16 test files / 51 tests** (API client, runtime config, clean-URL scroll restoration, sidebar persistence, editorial components, science TLE validator, satellite dossier views, and workspace pages).

### Serving Parity Check

After regenerating training intermediates (`data/work/samples.pkl`), verify exact agreement between offline training features and the runtime `Forecaster`:

```bash
python tests/test_serving_parity.py
```

---

## Reproducing the Scientific Pipeline

```bash
pip install -r requirements-ingest.txt

export SPACETRACK_USER=...
export SPACETRACK_PASS=...

python src/spacetrack_data.py plan --leo 250 --meo 60 --geo 120   # writes config/catalog_plan.csv
python src/spacetrack_data.py fetch --days 1095                   # resumable, rate-limited (~1.6 h)
python src/build_series.py                                        # clean daily physical series
curl -o data/SW-All.csv https://celestrak.org/SpaceData/SW-All.csv
python src/forecast_data.py --seed 1                              # leakage-safe sample table
python src/eval_baselines.py                                      # gate 1: baselines vs persistence
python src/ml_residual_leo.py --ml_horizons 7                     # gate 2: ML residual correction
python src/calibrate_conformal.py                                 # conformal intervals + measured coverage
python tests/test_serving_parity.py                               # serving == training parity
python src/eval_events.py                                         # injected-burn recall benchmark
```

> **Important**: `requirements-ingest.txt` pins `scikit-learn==1.9.1` because `artifacts/ml_leo_a_h7.joblib` is serialized with that exact version. Retrain and re-export artifacts if upgrading `scikit-learn`.

---

## Deployment

### Render (`render.yaml` & `render.paid.yaml`)
- **Live URL**: [https://sputnik-centinela-web.onrender.com](https://sputnik-centinela-web.onrender.com)
- **Zero-Cost Free Tier (`render.yaml`)**: Deploys `sputnik-centinela-web` in `singapore` (`--workers 1`, `DB_POOL_SIZE=2`, `DB_MAX_OVERFLOW=1`, `WORKER_ENABLED=false`) paired with **Supabase** (PostgreSQL Session Pooler, JWKS `ES256` Auth, and private Storage bucket `centinela-private-uploads`). Queue-backed bulk imports gracefully return `503 Service Unavailable`.
- **Full Multi-Service Tier (`render.paid.yaml`)**: Adds the dedicated PostgreSQL background worker (`sputnik-centinela-worker`) and daily catalog refresh cron (`sputnik-centinela-refresh`), plus `preDeployCommand: "alembic upgrade head"`.

### GitHub Actions (`.github/workflows/`)
- **`ci.yml`**: Runs `alembic upgrade head` / `downgrade base` / `upgrade head`, `pytest -v tests/`, single-pass worker check (`python -m centinela.workers.worker --once`), and `scripts/refresh_catalog.py --seed` on pushes and PRs to `main`.
- **`deploy.yml`**: Triggers `RENDER_DEPLOY_HOOK_URL` after `ci.yml` succeeds on `main` (gated by `vars.RENDER_DEPLOY_ENABLED == 'true'`).
- **`daily.yml`**: Manual `workflow_dispatch` catalog refresh using `SPACETRACK_USER` and `SPACETRACK_PASS` secrets (`src/ingest_forecast.py --source spacetrack --refresh_sw`).

See `.env.example` for all supported environment variables.

---

## Limitations

- TLE/GP noise limits precision; burns below roughly `0.10–0.25 m/s` are not reliably detectable, and events appear only when the next element set is published (reported as an observation window rather than an exact burn instant).
- A maneuver occurring inside a forecast horizon degrades that forecast.
- GEO and MEO altitude forecasts use persistence due to station-keeping and carry wide empirical intervals.
- Observed event rates on unlabeled real data (`GEO ~26`, `LEO ~4`, `MEO ~0.6` per 1,000 satellite-days) mix real maneuvers with false alarms; only injected-burn recall is a verified ground-truth claim.
- Space weather beyond the latest observed day is not forecast.
- Review the Space-Track user agreement before redistributing raw or derived element data.

---

## License & Author

- **License**: [MIT](LICENSE)
- **Designed & built by**: **Krisvarish** · [github.com/Krisvarish](https://github.com/Krisvarish) · [kris7varish@gmail.com](mailto:kris7varish@gmail.com)
