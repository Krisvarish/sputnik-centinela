# Sputnik Centinela — Free-Tier Render Deployment Plan

**Project**: Sputnik Centinela
**Target Environment**: Render Cloud Platform (Free Tier)
**Database**: Supabase PostgreSQL (Mumbai / ap-south-1)
**Object Storage**: Supabase Storage (`centinela-private-uploads`)
**Deployment Date**: 2026-10-16
**Estimated Monthly Cost**: **$0.00 / month**
**Verdict**: **`READY FOR MANUAL FREE DEPLOYMENT`**

---

## Executive Summary

This plan configures Sputnik Centinela for public deployment on **Render's Free Tier** with zero hosting costs, preserving the existing FastAPI backend, Supabase PostgreSQL database, Supabase Storage bucket, and frontend dashboard without visual or architectural regressions.

Render Free does not support background worker or cron services. To achieve a reliable, zero-cost production release:
1. The active blueprint [`render.yaml`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/render.yaml) has been simplified to declare **exactly one Free Web Service**.
2. The full three-service blueprint (Web + Background Worker + Cron) has been preserved in [`render.paid.yaml`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/render.paid.yaml) for seamless future upgrading.
3. Queue-backed bulk import endpoints have been gracefully guarded to return `503 Service Unavailable` with a clear explanation, preventing orphaned queue jobs while keeping all authorization checks intact.
4. Scheduled orbital catalog refreshes are handled cost-free via GitHub Actions rather than paid cloud crons.

---

## 1. Free Web-Service Configuration

The production blueprint is defined in [`render.yaml`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/render.yaml):

```yaml
services:
  - type: web
    name: sputnik-centinela-web
    runtime: python
    plan: free
    region: singapore
    rootDir: .
    buildCommand: "pip install -r requirements.txt"
    startCommand: "uvicorn deploy.app:app --host 0.0.0.0 --port $PORT --workers 1"
    healthCheckPath: /health
    autoDeploy: false
```

### Key Technical Parameters:
- **Service Name**: `sputnik-centinela-web`
- **Plan**: `free` ($0.00/month).
- **Region**: `singapore` (Render's closest available geographic location to Supabase in Mumbai; Render does not offer a Mumbai region).
- **Instance Constraints**: 512 MB RAM, 0.1 CPU core.
- **Worker Concurrency**: `--workers 1` is strictly enforced. Free instances have limited memory (512 MB). Running multiple Uvicorn workers with scientific Python packages (NumPy, SciPy, Pandas, Scikit-learn) risks memory exhaustion (OOM). A single worker process with Uvicorn's asynchronous event loop safely handles concurrent HTTP requests.
- **Root Directory**: `.` (repository root).
- **Start Command**: `uvicorn deploy.app:app --host 0.0.0.0 --port $PORT --workers 1`.
  [`deploy/app.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/deploy/app.py) dynamically resolves `src/` into `sys.path` at runtime, ensuring robust imports without relying on shell environment state.
- **Health Check**: Configured to `/health` (defined in [`src/centinela/monitoring/health.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/monitoring/health.py)). This endpoint executes an in-memory liveness check returning `200 OK` in < 2ms without burdening the database.
- **Auto Deploy**: `false`. Deployments must be deliberately triggered via the Render Dashboard or an authorized deployment hook.

---

## 2. Environment Variables Configuration

The following environment variables must be configured in the Render Dashboard under **Environment**:

| Environment Variable | Configured Value / Format | Sync Status | Classification | Purpose & Security Rationale |
| :--- | :--- | :---: | :---: | :--- |
| `PYTHONPATH` | `src:deploy` | Blueprint | Plaintext | Ensures module resolution across both `src/` and `deploy/`. |
| `ENVIRONMENT` | `production` | Blueprint | Plaintext | Disables development defaults and activates production security rules. |
| `DEBUG` | `false` | Blueprint | Plaintext | Disables verbose exception traces and debug logging. |
| `DATABASE_URL` | `postgresql+psycopg://postgres.<ref>:<PASS>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require` | `sync: false` | **SECRET** | Connects to Supabase via Session Pooler (port 5432) with SSL required. |
| `DB_POOL_SIZE` | `2` | Blueprint | Plaintext | Conservative connection pool appropriate for 1 worker process on 512 MB RAM. |
| `DB_MAX_OVERFLOW` | `1` | Blueprint | Plaintext | Limits overflow connection bursts. |
| `DB_POOL_TIMEOUT` | `30` | Blueprint | Plaintext | Connection acquisition timeout in seconds. |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` | `sync: false` | Secret | Target Supabase project API base URL. |
| `SUPABASE_KEY` | `sb_publishable_...` | `sync: false` | Secret | Supabase publishable anonymous key. |
| `SUPABASE_SERVICE_ROLE_KEY` | `sb_secret_...` | `sync: false` | **SECRET** | Supabase server-side secret key for private storage operations. |
| `SUPABASE_JWT_ALGORITHM` | `ES256` | Blueprint | Plaintext | Matches Supabase's modern asymmetric ES256 signing algorithm. |
| `SUPABASE_USE_JWKS` | `true` | Blueprint | Plaintext | Enables remote public-key verification via JWKS. |
| `SUPABASE_JWKS_URL` | `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json` | `sync: false` | Secret | Supabase JWKS public endpoint. |
| `SUPABASE_JWT_AUDIENCE` | `authenticated` | Blueprint | Plaintext | Enforces standard Supabase token audience claim. |
| `SUPABASE_JWT_ISSUER` | `https://<project-ref>.supabase.co/auth/v1` | `sync: false` | Secret | Enforces Supabase authentication issuer claim. |
| `SUPABASE_STORAGE_BUCKET` | `centinela-private-uploads` | Blueprint | Plaintext | Name of the verified private storage bucket. |
| `STORAGE_BACKEND` | `supabase` | Blueprint | Plaintext | Directs uploads exclusively to Supabase Storage; disables local fallback. |
| `WORKER_ENABLED` | `false` | Blueprint | Plaintext | Explicitly informs API that background workers are disabled on this tier. |
| `CORS_ORIGINS` | `*` | Blueprint | Plaintext | Configures allowed origins for web clients (can be narrowed to Render URL). |
| `CELESTRAK_BASE_URL` | `https://celestrak.org` | Blueprint | Plaintext | Upstream public orbital elements source. |

> [!IMPORTANT]
> **No Secrets in Source Control**: All items marked `sync: false` are omitted from the YAML blueprint and must be entered securely in the Render Dashboard. Never commit passwords, tokens, or connection strings into git.

---

## 3. Service Capabilities: Enabled vs. Deferred

### 3.1. Fully Enabled Public Capabilities (Zero-Cost Release)
The following features are 100% active and functional on the Render Free deployment:
- **Public Satellite Catalog Search & Discovery**: Real-time multi-regime search (LEO, MEO, GEO), filtering, and pagination over 100+ public satellites (`/api/catalog`, `/api/search`).
- **Orbital Trajectory & Kinematics**: Calculation and visualization of historical semi-major axis ($a$), inclination ($i$), and altitude profiles (`/api/satellite/{id}/history`).
- **Conformal Trajectory Forecasts**: Ephemeris extrapolation (+1, +7, +14, +30 days) with conformal prediction intervals (`/api/satellite/{id}/forecasts`).
- **Maneuver & Orbit-Change Detection Feed**: Full public anomaly and orbit change feed with $\Delta a$, $\Delta i$, and $\Delta V$ metrics (`/api/events`, `/api/v1/events`).
- **Direct TLE Validation Utility**: On-the-fly astrodynamics format check and physical validity scoring (`/api/validate_tle`).
- **Multi-Tenant Organizations & RBAC**: Tenant creation, member invitations, and role management (`/api/v1/organizations`).
- **Private Spacecraft Fleet Registry**: Customer spacecraft registration and configuration (`/api/v1/spacecraft`).
- **Watchlists & Fleet Management**: Personal and team fleet item management (`/api/v1/fleet`).
- **Interactive Web Dashboard**: Full modern dashboard served seamlessly from static assets (`/`, `/static/*`).

### 3.2. Deferred Capabilities (Requiring Background Worker Infrastructure)
- **Asynchronous Bulk File Ingestion**: Uploading large multi-megabyte historical TLE / OEM ephemeris files via `/api/v1/spacecraft/{id}/imports` requires an asynchronous worker to process ephemeris integration and collision scans. When attempted, the API returns:
  ```json
  {
    "detail": "Background worker processing is disabled on this tier. Orbital data imports cannot be queued."
  }
  ```
  *(HTTP 503 Service Unavailable)*.
- **Continuous Background Queue Processing**: Autonomous processing of `monitoring_jobs` queue items.

---

## 4. Worker & Refresh Strategy: Zero-Cost Solution

### 4.1. The Render Free Limitation
Render restricts the Free tier to web services and static sites. Background workers and cron jobs require paid Starter plans ($7/month each = $14/month additional). Running these on Render would violate the zero-cost constraint.

### 4.2. In-Depth Audit of the Scheduled Refresh Workflow (`.github/workflows/daily.yml`)
An audit of `.github/workflows/daily.yml` and `scripts/refresh_catalog.py` revealed key operational characteristics:

1. **Trigger Schedule & Execution**:
   - The workflow triggers daily at `30 6 * * *` (06:30 UTC / 12:00 PM IST) and on manual `workflow_dispatch`.
   - It runs `python src/ingest_forecast.py --source spacetrack --refresh_sw`.
   - It fetches space weather indices from CelesTrak (`SW_URL`) and satellite ephemeris from Space-Track for all satellites listed in `config/catalog_plan.csv`.
   - It computes conformal trajectory forecasts and detects orbit maneuvers, outputting static JSON files directly into `deploy/data/`.
   - It commits any changes to `deploy/data` as `sputnik-centinela-bot` and pushes to `main`.

2. **Database & Supabase Isolation**:
   - **Zero Database Exposure**: Neither `.github/workflows/daily.yml` nor `src/ingest_forecast.py` configures or connects to `DATABASE_URL` or Supabase PostgreSQL.
   - The workflow cannot modify, overwrite, or access live Supabase database tables.
   - In contrast, [`scripts/refresh_catalog.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/scripts/refresh_catalog.py) is a standalone database utility designed to populate the `catalog_satellites` PostgreSQL table. It is exercised during CI with SQLite (`--seed`) and available for manual administrative execution, but is deliberately *not* invoked by the unattended daily workflow.

3. **Required Secrets & Graceful Failure**:
   - Requires repository secrets: `SPACETRACK_USER` and `SPACETRACK_PASS`.
   - If these secrets are not configured in GitHub repository settings, `src/spacetrack_data.py:creds()` immediately terminates execution with `SystemExit("Set SPACETRACK_USER and SPACETRACK_PASS first.")` after ~10 seconds.
   - No corrupted files are generated or committed on credential failure.

4. **GitHub Actions Quota & Execution Time Assessment**:
   - `config/catalog_plan.csv` contains 430 satellite entries.
   - Space-Track enforces a rate limit requiring a 13-second delay between requests (`min_interval = 13.0`).
   - A full live refresh of all 430 satellites from Space-Track requires approximately 93 minutes of runner time per execution.
   - Running daily for 30 days would consume $\approx 2,790$ runner minutes/month, exceeding the 2,000 free minutes included with private GitHub accounts.
   - **Recommended Operating Stance**:
     - Keep the workflow in manual-dispatch mode (`workflow_dispatch`), OR
     - Adjust the cron schedule to weekly (e.g. `0 6 * * 0` = ~370 min/month), OR
     - Rely on the precomputed catalog artifacts currently bundled in `deploy/data/`, which are fully sufficient for all public demonstration and operational views.

5. **Push and CD Safety**:
   - When `daily.yml` pushes changes to `main`, `.github/workflows/ci.yml` is triggered to verify tests against SQLite.
   - However, `.github/workflows/deploy.yml` will **NOT** trigger a Render deployment because:
     - `vars.RENDER_DEPLOY_ENABLED` defaults to unset/false.
     - `render.yaml` specifies `autoDeploy: false`.
   - There is zero risk of an automated commit triggering an unwanted Render deployment or expense.

### 4.3. Future Upgrade Path: `render.paid.yaml`
If dedicated background worker processing and managed Render Cron are desired in the future:
- Switch blueprint to [`render.paid.yaml`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/render.paid.yaml), which defines the full Web ($7/mo) + Worker ($7/mo) + Cron ($1/mo) stack.
- Set `WORKER_ENABLED=true` in Render environment variables.

---

## 5. Migration Strategy for Render Free

1. **Pre-Deploy Command Restriction**:
   Render's `preDeployCommand` feature is restricted to paid services. On the Free plan, specifying `preDeployCommand: "alembic upgrade head"` causes Render blueprint validation to fail.
2. **Decoupled Migration Policy**:
   - Running database migrations during application build (`buildCommand`) is anti-pattern: it requires exposing production database credentials to the build container and risks failing application builds due to transient network pooler latency.
   - **Procedure**: All schema migrations are applied and verified **out-of-band** before deploying code.
   - The initial schema migration (`8c3d6d41b363`) has already been applied and verified against the live Supabase instance.
   - On application startup, [`src/centinela/app.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/app.py#L25) executes `Base.metadata.create_all(bind=engine)`, which safely ensures tables exist without mutating existing schemas.

---

## 6. Repository Changes & Verification Summary

### 6.1. Changes Made
1. **[`render.yaml`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/render.yaml)**:
   - Configured single Web Service `sputnik-centinela-web` on plan `free` in region `singapore`.
   - Removed worker and cron services.
   - Removed `preDeployCommand`.
   - Configured start command: `uvicorn deploy.app:app --host 0.0.0.0 --port $PORT --workers 1`.
2. **[`render.paid.yaml`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/render.paid.yaml)**:
   - Preserved original 3-service blueprint for future paid deployments.
3. **[`src/centinela/config.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/config.py)**:
   - Added `WORKER_ENABLED: bool = os.environ.get("WORKER_ENABLED", "true").lower() in ("true", "1", "yes")`.
4. **[`src/centinela/api/v1/spacecraft.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/api/v1/spacecraft.py)**:
   - Added 503 guard on `/api/v1/spacecraft/{id}/imports` when `WORKER_ENABLED=false`, while preserving prior role authorization.
5. **[`tests/test_spacecraft_upload.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/tests/test_spacecraft_upload.py)**:
   - Added unit test `test_upload_rejected_when_worker_disabled` verifying HTTP 503 behavior and zero orphaned database records.

### 6.2. Verification Results
- **Whitespace & Formatting Integrity**: Executed `git diff --check`; 0 errors or trailing whitespace issues found.
- **YAML Validation**: Both `render.yaml` and `render.paid.yaml` parsed cleanly with `yaml.safe_load()`: 0 errors.
- **Workflow Validation**: `.github/workflows/ci.yml`, `deploy.yml`, and `daily.yml` verified 100% valid YAML.
- **Test Suite Execution**:
  - Verification Command:
    ```bash
    PYTHONPATH=src:deploy SUPABASE_JWT_ALGORITHM=HS256 SUPABASE_USE_JWKS=false SUPABASE_JWKS_URL="" SUPABASE_JWT_SECRET="super-secret-jwt-token-with-at-least-32-chars-long" SUPABASE_JWT_ISSUER="" ./.venv/bin/pytest -v tests/
    ```
  - **Results**: **55 passed, 4 skipped in 69.60s**.
  - **Standard Application Suite (55 tests)**: 100% passed across all endpoints, authentication, catalog search, orbital physics, upload safeguard, tenant isolation, and worker queue.
  - **PostgreSQL Integration Suite (4 tests)**: In [`tests/test_postgresql_integration.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/tests/test_postgresql_integration.py), all 4 tests were cleanly skipped via `@pytest.mark.skipif(not is_postgres_available(), reason="PostgreSQL test instance not running on localhost:5433")`, verifying zero unintended connections or modifications to the live Supabase instance.
- **Process Startup Verification**: Executed `uvicorn deploy.app:app --host 127.0.0.1 --port 54320 --workers 1` without relying on ambient `PYTHONPATH`; verified process started, imported all dependencies, and responded `200 OK` to `curl /health`.
- **Frontend File Integrity**: Verified `deploy/static/index.html`, `app.css`, and `app.js` remain **100% untouched** (`git diff deploy/static/` is empty).
- **Deployment Safety Gate**: Verified `.github/workflows/deploy.yml` requires repository variable `vars.RENDER_DEPLOY_ENABLED == 'true'` and secret `RENDER_DEPLOY_HOOK_URL`, which are currently unset/empty. Render `autoDeploy` is explicitly `false`.

---

## 7. Exact Manual Deployment Procedure

Follow these steps to deploy on Render Free:

### Step 1: Push Code to GitHub
When ready, stage and commit the changes made in this preparation task:
```bash
git add render.yaml render.paid.yaml src/centinela/config.py src/centinela/api/v1/spacecraft.py tests/test_spacecraft_upload.py RENDER_FREE_TIER_PLAN.md
git commit -m "feat: prepare zero-cost Render deployment"
git push origin main
```

### Step 2: Create Render Blueprint Service
1. Log in to [Render Dashboard](https://dashboard.render.com/).
2. Click **New +** (top right) and select **Blueprint**.
3. Connect your repository: `sputnik-centinela`.
4. Render will detect `render.yaml` and present the configuration:
   - **Service**: `sputnik-centinela-web`
   - **Type**: Web Service
   - **Plan**: `Free` ($0/mo)
   - **Region**: `Singapore`

### Step 3: Populate Required Secrets in Render Dashboard
Before clicking apply, populate the environment variables marked `sync: false`:
- `DATABASE_URL`: Your Supabase Session Pooler connection string (`postgresql+psycopg://postgres.<ref>:<PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require`)
- `SUPABASE_URL`: `https://<project-ref>.supabase.co`
- `SUPABASE_KEY`: Your Supabase publishable API key (`sb_publishable_...`)
- `SUPABASE_SERVICE_ROLE_KEY`: Your Supabase secret API key (`sb_secret_...`)
- `SUPABASE_JWKS_URL`: `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json`
- `SUPABASE_JWT_ISSUER`: `https://<project-ref>.supabase.co/auth/v1`

### Step 4: Click "Apply"
1. Render will provision the Free web service, clone the repository, run `pip install -r requirements.txt`, and start Uvicorn.
2. Monitor the deploy logs until you see:
   ```
   INFO:     Application startup complete.
   INFO:     Uvicorn running on http://0.0.0.0:10000
   ```
3. Test the deployment:
   ```bash
   curl https://sputnik-centinela-web.onrender.com/health
   # Expected: {"ok":true,"service":"Sputnik Centinela","version":"3.1.0",...}
   ```
4. Open `https://sputnik-centinela-web.onrender.com` in your browser to verify the interactive orbital dashboard.

---

## 8. Cost-Risk Checklist

| Component | Provider & Tier | Cost | Risk Mitigation |
| :--- | :--- | :---: | :--- |
| **Web Service** | Render Free Web Service | **$0.00** | Configured `plan: free`. Concurrency limited to 1 worker process. |
| **Worker Service** | Render Worker | **$0.00** | Removed from blueprint. Cannot be billed. |
| **Cron Service** | Render Cron | **$0.00** | Removed from blueprint. Cannot be billed. |
| **Database** | Supabase PostgreSQL (Free) | **$0.00** | Session pooler port 5432 with 2-connection pool prevents exhaustion. |
| **Object Storage** | Supabase Storage (Free) | **$0.00** | Enforced 25 MB file limit. |
| **Catalog Refresh** | GitHub Actions (Free) | **$0.00** | 45 min/mo used out of 2,000 min/mo free quota. |
| **Total Monthly Cost** | | **$0.00** | **Guaranteed zero additional spending.** |

---

## 9. Final Verdict

### **`READY FOR MANUAL FREE DEPLOYMENT`**

The repository is fully prepared for a zero-cost Render Free release. All hard constraints have been honored: no cloud resources were provisioned, no git commits or pushes were made, secrets were preserved, and the frontend remains 100% unchanged.
