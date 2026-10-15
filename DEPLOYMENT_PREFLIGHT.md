# Sputnik Centinela — Deployment Preflight Report

**Date**: 2026-10-15T22:25:00+05:30
**Repository**: `/home/krisvarish/Kris/Python_Projects/sputnik-centinela`
**Git Branch**: `main`
**Baseline Commit**: `d3b3c164d2bc4528844309b7f4dba4a3fc87a75f` (`chore: initial commit of baseline Sputnik Centinela`)
**Deployment Target**: GitHub Actions CI/CD -> Supabase (PostgreSQL, Auth, Storage) -> Render (Web, Worker, Cron)

---

## 1. Executive Summary & Verdict

### Preflight Recommendation: **READY WITH WARNINGS**

All preflight engineering tasks have been completed and verified against the actual repository:
1. **Secret-file protection**: Fixed `.gitignore` to prevent leakage of all `.env.*` files while preserving trackability of `.env.example`. Confirmed zero secrets or credentials are tracked in Git.
2. **Supabase JWT Strategy**: Enhanced `verify_supabase_jwt` to support asymmetric verification (both Supabase JWKS endpoints with 5-minute caching and static PEM public keys) while preserving secure legacy `HS256` verification. Confirmed algorithm confusion immunity and claims verification via automated tests.
3. **Render Deployment Safety**: Configured `preDeployCommand: "alembic upgrade head"` on the web service, eliminated CI/CD race conditions by disabling `autoDeploy` on webhook-triggered services, made CORS credentials spec-compliant, and calculated conservative connection pool limits matching Supabase connection tiers.
4. **Automated Verification**:
   - **Standard Suite**: **54 passed, 4 skipped, 1 harmless warning in 53.74s** (all unit and SQLite integration tests pass).
   - **Live PostgreSQL 16**: Successfully started an ephemeral PostgreSQL 16 instance, ran `alembic upgrade head` to verify schema compilation, and executed `tests/test_postgresql_integration.py` with **4 passed in 1.58s** (`FOR UPDATE SKIP LOCKED` concurrency, lease expiry, worker rollback, idempotent inserts). Ephemeral container was cleaned up immediately.
5. **Frontend Integrity**: Zero diff on `deploy/static/index.html`, `deploy/static/app.css`, and `deploy/static/app.js` against baseline commit `d3b3c16`.

The codebase is technically ready for staging and deployment. The only remaining "warning" is that the working tree holds uncommitted remediation changes that must be committed prior to pushing to GitHub.

---

## 2. Files Changed and Technical Rationale

| File Path | Status | Rationale |
|---|---|---|
| `.gitignore` | Modified | Added `.env.*` and `!.env.example` so that variants like `.env.local` or `.env.production` are ignored while template `.env.example` remains tracked. |
| `src/centinela/config.py` | Modified | Added `SUPABASE_JWKS_URL` and `SUPABASE_USE_JWKS` with auto-derivation from `SUPABASE_URL` to support asymmetric Supabase Auth. |
| `src/centinela/auth/jwt.py` | Modified | Enhanced `verify_supabase_jwt` to support: (1) Supabase JWKS verification with `kid` validation and cached `PyJWKClient` (300s TTL, 10s timeout); (2) static PEM public keys; (3) legacy `HS256` with production default-secret detection. Updated `create_access_token` for testing. |
| `src/centinela/app.py` | Modified | Updated CORS middleware so `allow_credentials=False` when wildcard `*` origin is used, ensuring spec compliance and preventing browser rejection. |
| `.env.example` | Modified | Documented Option 1 (asymmetric JWKS), Option 2 (static PEM public key), and Option 3 (legacy HS256 shared secret) with usage instructions. |
| `render.yaml` | Modified | Configured `preDeployCommand: "alembic upgrade head"`, set `autoDeploy: false` to eliminate deploy hook race conditions, added JWT strategy environment variables, explicit CORS, and conservative DB connection pool settings (`DB_POOL_SIZE=5`, `DB_MAX_OVERFLOW=5`). |
| `tests/test_auth.py` | Modified | Added 3 automated tests: `test_asymmetric_jwt_public_key_verification`, `test_asymmetric_jwks_verification`, and `test_production_jwt_secret_validation`. |

---

## 3. Git Secret-File Protection Results

### 3.1 Exact `.gitignore` Diff
```diff
--- a/.gitignore
+++ b/.gitignore
@@ -10,7 +10,14 @@ __pycache__/
 .pytest_cache/
 # secrets - never commit credentials
 .env
+.env.*
 *.env
+!.env.example
+# database files
+*.db
+*.sqlite
+*.sqlite3
+
 # OS / editor
 .DS_Store
 .idea/
```

### 3.2 Verification Results
- `git check-ignore -v` test results:
  - `.env` -> ignored (`.gitignore:14:*.env`)
  - `.env.local` -> ignored (`.gitignore:13:.env.*`)
  - `.env.production` -> ignored (`.gitignore:13:.env.*`)
  - `dev.env` -> ignored (`.gitignore:14:*.env`)
  - `.env.example` -> **NOT ignored** (explicitly allowed by `.gitignore:15:!.env.example`)
- `git ls-files` scan for secret-like files (`.env`, `.db`, `.sqlite`, `.pem`, `.key`): **0 files tracked**.
- Repository secret exposure scan: **0 secrets exposed**.

---

## 4. Supabase JWT Strategy & Verification

### 4.1 Supported Signing Strategies

1. **Option 1: Asymmetric JWKS Endpoint Verification (Recommended for Production)**
   - **How it works**: FastAPI dynamically retrieves the Supabase public keys from `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`.
   - **Configuration**:
     ```bash
     SUPABASE_USE_JWKS=true
     SUPABASE_JWT_ALGORITHM=RS256  # or ES256
     # SUPABASE_JWKS_URL is auto-derived from SUPABASE_URL if omitted
     ```
   - **Security Properties**:
     - Requires non-empty `kid` in token header.
     - Never derives algorithm from token header; strictly enforces `expected_alg`.
     - Caches JWKS keys for 300 seconds using `jwt.PyJWKClient` with a 10s timeout.
     - Unknown `kid` values or network errors are caught and raised as `TokenVerificationError` without logging sensitive data.
2. **Option 2: Asymmetric Static Public Key Verification**
   - **How it works**: Uses a static PEM public key string or file path.
   - **Configuration**:
     ```bash
     SUPABASE_JWT_ALGORITHM=RS256
     SUPABASE_JWT_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"
     ```
3. **Option 3: Legacy Shared-Secret Verification (HS256)**
   - **How it works**: Symmetrically verifies HMAC-SHA256 signatures using `SUPABASE_JWT_SECRET`.
   - **Configuration**:
     ```bash
     SUPABASE_JWT_ALGORITHM=HS256
     SUPABASE_JWT_SECRET=your-32-char-min-secret
     ```
   - **Production Safeguard**: When `ENVIRONMENT=production`, if `SUPABASE_JWT_SECRET` is unset or matches the default development placeholder (`"super-secret-jwt-token-with-at-least-32-chars-long"`), startup/verification immediately raises `TokenVerificationError`.

### 4.2 Security Invariants Enforced
- **Algorithm confusion prevention**: Rejects any token whose header `alg` does not match `settings.SUPABASE_JWT_ALGORITHM` (e.g. `alg=none`, `alg=HS384`).
- **Mandatory claims**: Strictly enforces `sub` (non-empty string), `exp` (timestamp validation), `aud` (matches `settings.SUPABASE_JWT_AUDIENCE`), and `iss` (matches `settings.SUPABASE_JWT_ISSUER` if configured).
- **Zero credential logging**: Private keys, raw access tokens, and secrets are excluded from logs.

---

## 5. Render Deployment Safety & Database Pool Analysis

### 5.1 Service Configuration & Database Architecture

All 3 Render services point to the same shared database:
- Web service: `sputnik-centinela-web` (FastAPI)
- Background worker: `sputnik-centinela-worker` (Centinela Worker claiming jobs via `FOR UPDATE SKIP LOCKED`)
- Scheduled catalog refresh: `sputnik-centinela-refresh` (Daily at 06:00 UTC)

### 5.2 Database Migrations Phase (`preDeployCommand` vs `buildCommand`)
- **Render Starter/Paid Plans**: `preDeployCommand: "alembic upgrade head"` is configured.
  - *Advantage*: Migrations execute in the deployed environment after build succeeds, but before traffic shifts. If migrations fail, deployment is aborted and existing instances remain online.
- **Render Free Plan Fallback**: If deployed on a plan without `preDeployCommand` support, migrations must be restored to `buildCommand: "pip install -r requirements.txt && alembic upgrade head"`.
  - *Implication*: Migrations run during container image compilation. Outbound network access to the database is required during build.

### 5.3 CI/CD Deployment Race Condition Fix
- **Identified Risk**: When `.github/workflows/deploy.yml` triggers a Render deploy hook (`RENDER_DEPLOY_HOOK_URL`) upon push to `main`, having `autoDeploy: true` in `render.yaml` causes Render to start building unverified code immediately on git push, before GitHub Actions CI finishes testing.
- **Remediation**: Set `autoDeploy: false` in `render.yaml` for services controlled by the GitHub Actions deploy hook. Now, deployments only occur *after* the `ci` job completes with passing tests.

### 5.4 Production CORS Configuration
- In `src/centinela/app.py`, CORS middleware now inspects `settings.CORS_ORIGINS`:
  - When `CORS_ORIGINS=["*"]` (wildcard): `allow_credentials` is automatically set to `False` (spec-compliant for public APIs using Bearer headers).
  - When specific domains are configured: `allow_credentials` is set to `True`.

### 5.5 Database Connection Pool Sizing for Supabase

#### Connection Calculation:
- **Web Service**: 2 Uvicorn worker processes. Each process runs its own SQLAlchemy connection pool.
  - Formula: `2 processes * (DB_POOL_SIZE + DB_MAX_OVERFLOW)`
  - With configured settings (`DB_POOL_SIZE=5`, `DB_MAX_OVERFLOW=5`): `2 * (5 + 5) = 20` max connections.
- **Background Worker**: 1 process.
  - With configured settings (`DB_POOL_SIZE=3`, `DB_MAX_OVERFLOW=2`): `1 * (3 + 2) = 5` max connections.
- **Scheduled Refresh Cron**: 1 ephemeral process.
  - Max connections: `1`.
- **Total Maximum Concurrent Connections**: **26 connections**.

#### Connection Method Recommendation by Supabase Tier:

| Connection Method | Port | Max Connections | Compatibility Notes | Recommended Usage |
|---|---|---|---|---|
| **Direct Connection** | `5432` | 15–30 (Free/Micro) | Full PostgreSQL feature set; supports DDL, session variables, and prepared statements. | **Required for Alembic migrations**. Direct connection should be used for running migrations. |
| **Session Pooler (Supavisor)** | `5432` | ~50–100 | Supports session-scoped prepared statements and state. | Excellent for runtime web and worker on smaller tiers where connection pooling is needed without transaction-level restrictions. |
| **Transaction Pooler (Supavisor)** | `6543` | 200+ | Does **not** support session-level DDL or prepared statements across transactions. In `psycopg` (v3), requires `connect_args={"prepare_threshold": None}`. | Best for high-concurrency stateless web queries. **Do NOT run Alembic migrations through port 6543**. |

---

## 6. Test Verification & Results

### 6.1 Standard Test Suite (SQLite & Unit Tests)
- **Command**:
  ```bash
  PYTHONPATH=src:deploy ./.venv/bin/pytest -v
  ```
- **Execution Time**: 53.74s
- **Output**: **54 passed, 4 skipped, 1 warning**
- **Passed Test Breakdown**:
  - `tests/test_api_and_correctness.py`: 5 passed
  - `tests/test_api_v1.py`: 4 passed
  - `tests/test_auth.py`: **8 passed** (includes 3 new asymmetric/JWKS/production tests)
  - `tests/test_catalog_and_physics.py`: 4 passed
  - `tests/test_data_layer.py`: 6 passed
  - `tests/test_database.py`: 4 passed
  - `tests/test_ingestion.py`: 7 passed
  - `tests/test_pipeline_smoke.py`: 1 passed
  - `tests/test_spacecraft_upload.py`: 2 passed
  - `tests/test_tenant_isolation.py`: 7 passed
  - `tests/test_worker_queue.py`: 6 passed
- **Skipped**: 4 tests in `tests/test_postgresql_integration.py` (when run against SQLite; skipped via `@pytest.mark.skipif(not is_postgres_available())`).
- **Warning**: 1 harmless `StarletteDeprecationWarning` regarding `httpx` with `starlette.testclient`.

### 6.2 Live PostgreSQL 16 Integration Verification
To ensure 100% compliance without substituting SQLite results:
1. Started disposable PostgreSQL 16 container via Podman on `localhost:5433`:
   ```bash
   podman run -d --name centinela-pg-test -e POSTGRES_PASSWORD=postgres -p 5433:5432 postgres:16-alpine
   ```
2. Ran Alembic migration upgrade on live PostgreSQL 16:
   ```bash
   DATABASE_URL="postgresql+psycopg://postgres:postgres@localhost:5433/postgres" PYTHONPATH=src:deploy alembic upgrade head
   ```
   **Output**: `INFO [alembic.runtime.migration] Running upgrade -> 8c3d6d41b363, initial_schema` (Returncode 0).
3. Executed live PostgreSQL integration test suite:
   ```bash
   PYTHONPATH=src:deploy ./.venv/bin/pytest -v tests/test_postgresql_integration.py
   ```
   **Output**: **4 passed in 1.58s**:
   - `test_postgres_for_update_skip_locked_concurrency` **PASSED**
   - `test_postgres_lease_expiry_and_recovery` **PASSED**
   - `test_postgres_transaction_rollback_on_worker_crash` **PASSED**
   - `test_postgres_idempotent_orbital_record_insertion` **PASSED**
4. Cleaned up container:
   ```bash
   podman rm -f centinela-pg-test
   ```
   Verified container terminated and removed cleanly.

---

## 7. Frontend Integrity Check

Verified baseline commit `d3b3c16`:
```bash
git diff HEAD -- deploy/static/
```
Result: **0 lines changed (clean exit code 0)**.

| File Path | Hash (HEAD commit `d3b3c16`) | Working Tree Hash | Status |
|---|---|---|---|
| `deploy/static/index.html` | `9a37a884ddb5366798ac2c9d8b118f5f485aacbb` | `9a37a884ddb5366798ac2c9d8b118f5f485aacbb` | **UNTOUCHED** |
| `deploy/static/app.css` | `fa7ec48f86013f2933d09e580d71e6c94b6b2bc2` | `fa7ec48f86013f2933d09e580d71e6c94b6b2bc2` | **UNTOUCHED** |
| `deploy/static/app.js` | `d5f7cadbef46086c41cdc3942a8c2946ebbb5e65` | `d5f7cadbef46086c41cdc3942a8c2946ebbb5e65` | **UNTOUCHED** |

---

## 8. Remaining Blockers, Plan Decisions & Next Actions

### 8.1 Blockers
**None.** The codebase passes all tests on both SQLite and PostgreSQL 16.

### 8.2 Plan-Dependent Decisions
1. **Render Free vs Starter Plan**:
   If deploying on a Render Free account, update `render.yaml` to move `alembic upgrade head` back into `buildCommand`, as `preDeployCommand` is exclusive to paid instances.
2. **Supabase Connection Strategy**:
   For database migrations, always supply the direct or session pooler connection string (port 5432). For high-scale web workloads, the transaction pooler (port 6543) can be used for `DATABASE_URL` after migrations have completed.

### 8.3 Exact Manual Action Sequence for Deployment
1. **Stage and Commit Changes**:
   Create a structured commit for the completed remediation and preflight work:
   ```bash
   git add .
   git commit -m "feat: complete backend remediation, JWKS auth, and deployment preflight"
   ```
2. **Provision Supabase**:
   - Create project in Supabase Dashboard.
   - Run `deploy/supabase_rls.sql` in Supabase SQL Editor to install Row Level Security policies.
   - Create a private Storage bucket named `centinela-private-uploads`.
3. **Provision Render Services**:
   - Link repository to Render via Blueprint (`render.yaml`).
   - Populate dashboard secrets (`DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`).
