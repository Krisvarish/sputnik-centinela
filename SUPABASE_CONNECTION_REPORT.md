# Supabase Connection Verification & Initial Database Setup Report

**Project**: Sputnik Centinela  
**Target Environment**: Supabase Managed PostgreSQL (Session Pooler)  
**Execution Timestamp**: 2026-10-16 00:05 UTC+05:30  
**Status**: Successfully Verified & Initialized  

---

## 1. Git-Ignore & Local Environment Safety Verification

* **Command**: `git check-ignore -v .env`
  * **Result**: `.gitignore:14:*.env	.env`
* **Command**: `git status --short`
  * **Result**: `.env` is completely ignored by Git and has never been staged or committed.
* **Safety Confirmation**: No credentials, passwords, tokens, or `.env` contents were exposed, printed, or staged into Git history.

---

## 2. Sanitized Connection Target & Read-Only Connection Results

* **Connection Protocol**: PostgreSQL via SQLAlchemy 2.0 with `psycopg` (psycopg3 v3.3.6)
* **Connection Method**: Supabase Session Pooler (Supavisor)
* **Target Host**: `aws-0-ap-south-1.pooler.supabase.com`
* **Target Region**: Mumbai / South Asia (`ap-south-1`)
* **Target Port**: `5432`
* **Target Database**: `postgres`
* **Target User**: `postgres.gdmohgadvznlvywtnsnv` (Project ref: `gdmohgadvznlvywtnsnv`)
* **Read-Only Verification Query**:
  ```sql
  SELECT current_database(), current_user, version();
  ```
  * `current_database()`: `postgres`
  * `current_user`: `postgres`
  * `version()`: `PostgreSQL 17.11 on x86_64-pc-linux-gnu, compiled by gcc (Debian 12.2.0-14) 12.2.0, 64-bit`

---

## 3. Database & SSL Verification Results

* **SSL Mode**: `sslmode=require` configured in connection parameters.
* **Server-Side SSL (`SHOW ssl`)**: `on`
* **Client-Side Connection SSL (`pgconn.ssl_in_use`)**: `True`
* **Pooler Architecture Note**: Supavisor connects to the backend PostgreSQL engine across internal loopback / Unix sockets (`pg_stat_ssl` reflects internal proxy backend), while client traffic over the public internet to port 5432 is strictly SSL-encrypted. Connections without SSL are rejected.

---

## 4. Initial Database State (Before Migration)

* **Public Schema Table Count**: `0` tables (`[]`).
* **`alembic_version` Table**: Did not exist.
* **Alembic Revisions**: None recorded.
* **Existing Application Tables**: None present (`set()`).
* **Evaluation**: Clean slate confirmed. No conflicting schemas or application data existed.

---

## 5. Alembic Migration Execution

* **Command Executed**:
  ```bash
  alembic upgrade head
  ```
* **Execution Summary**:
  ```text
  INFO  [alembic.runtime.migration] Context impl PostgresqlImpl.
  INFO  [alembic.runtime.migration] Will assume transactional DDL.
  INFO  [alembic.runtime.migration] Running upgrade  -> 8c3d6d41b363, initial_schema
  ```
* **Result**: Exit code `0` (Success). Applied migration revision `8c3d6d41b363`.

---

## 6. Post-Migration Verification & Confirmed Schema

* **Command**: `alembic current`
  * **Reported Head**: `8c3d6d41b363 (head)`
* **Alembic Version in Database**: `8c3d6d41b363` (verified via `SELECT version_num FROM alembic_version`)
* **Confirmed Tables in `public` Schema (15 total: 14 application tables + 1 alembic tracking table)**:

| Table Name | Column Count | Primary Key | Foreign Keys | Indexes | Row Count |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `alembic_version` | 1 | `version_num` | 0 | 0 | 1 |
| `anomaly_events` | 17 | `id` | 2 (`catalog_satellites`, `spacecraft`) | 6 | 0 |
| `audit_records` | 10 | `id` | 2 (`organizations`, `user_profiles`) | 7 | 0 |
| `catalog_satellites` | 16 | `id` | 0 | 6 | 0 |
| `data_imports` | 16 | `id` | 2 (`organizations`, `spacecraft`) | 6 | 0 |
| `data_sources` | 12 | `id` | 2 (`catalog_satellites`, `spacecraft`) | 3 | 0 |
| `fleet_items` | 8 | `id` | 4 (`catalog_satellites`, `organizations`, `spacecraft`, `user_profiles`) | 10 | 0 |
| `forecast_points` | 14 | `id` | 1 (`forecast_runs`) | 3 | 0 |
| `forecast_runs` | 15 | `id` | 2 (`catalog_satellites`, `spacecraft`) | 5 | 0 |
| `monitoring_jobs` | 21 | `id` | 3 (`data_imports`, `organizations`, `spacecraft`) | 9 | 0 |
| `orbital_records` | 26 | `id` | 3 (`catalog_satellites`, `data_imports`, `spacecraft`) | 7 | 0 |
| `org_memberships` | 7 | `id` | 2 (`organizations`, `user_profiles`) | 4 | 0 |
| `organizations` | 7 | `id` | 1 (`user_profiles`) | 2 | 0 |
| `spacecraft` | 21 | `id` | 2 (`catalog_satellites`, `organizations`) | 7 | 0 |
| `user_profiles` | 7 | `id` | 0 | 2 | 0 |

---

## 7. Row-Level Security (RLS) Policy Review (`deploy/supabase_rls.sql`)

> [!NOTE]
> `deploy/supabase_rls.sql` was **reviewed only** and was **not executed** against the Supabase database during this phase.

### A. Tables Receiving RLS Policies
1. `catalog_satellites`: Public read-only policy (`USING (true)`).
2. `user_profiles`: Users can select and update their own profile (`id = auth.uid()::text`).
3. `organizations`: Active members can view organizations they belong to.
4. `org_memberships`: Active members can view memberships within their organizations.
5. `spacecraft`: Active members can view spacecraft; `owner` and `operator` can insert/update; only `owner` can delete.
6. `data_imports`: Active members can view imports; `owner` and `operator` can create imports.
7. `orbital_records`: Users can view public catalog records or private spacecraft records belonging to their active organizations.
8. `forecast_runs`: Users can view forecasts for catalog satellites or accessible organization spacecraft.
9. `forecast_points`: Users can view points linked to accessible forecast runs.
10. `anomaly_events`: Users can view anomalies linked to catalog satellites or accessible organization spacecraft.
11. `monitoring_jobs`: Active members can view jobs associated with their organization.
12. `fleet_items`: Users can view and manage personal items (`user_id = auth.uid()::text`) or organization items.

### B. Compatibility with Schema and Supabase Auth Setup
* **Identifier Matching**: All policies cast `auth.uid()::text` to match the schema's `sa.String(36)` UUID representation across `user_profiles.id`, `org_memberships.user_id`, and `audit_records.user_id`.
* **Asymmetric JWKS Compatibility**: Supabase Auth issues JWTs with `sub` matching `auth.uid()`, aligning with the ES256 asymmetric signing configuration in `.env`.
* **Recursive RLS Consideration**: The `org_memberships` policy queries `org_memberships` in its subquery (`SELECT org_id FROM org_memberships WHERE user_id = auth.uid()::text AND status = 'active'`). In PostgreSQL, querying the same table inside a policy can cause recursion unless encapsulated in a `SECURITY DEFINER` function (e.g. `get_user_org_ids()`).

### C. Private Tables Missing Policy Coverage
* `audit_records`: RLS is enabled, but **no policies** are defined. In PostgreSQL, enabling RLS without policies denies all access to non-superusers (`anon`, `authenticated`). Only the service role or direct connection can access audit logs. This prevents user tampering, but if organization owners need to view audit logs directly via Supabase client, an explicit read policy will be required.
* `data_sources`: RLS is enabled, but **no policies** are defined. Direct client access is completely blocked.
* **Missing Mutation Policies**: Direct client INSERT/UPDATE/DELETE is intentionally disallowed on `organizations`, `org_memberships`, `catalog_satellites`, `orbital_records`, `forecast_runs`, `forecast_points`, `anomaly_events`, and `monitoring_jobs`.

### D. Operations Relying on FastAPI Application-Level RBAC
Because the FastAPI application connects with backend service/pooler credentials, all requests served through the FastAPI API router rely on application-level RBAC:
* Tenant validation via `src/centinela/auth/dependencies.py` (`require_org_member`, `require_org_role`, `require_tenant_context`).
* Administrative operations (organization creation, membership management).
* Asynchronous job queue leases and worker lifecycle (`src/centinela/workers/worker.py`).
* Public catalog seeding (`python scripts/refresh_catalog.py --seed`).

---

## 8. Limitations & Next Actions

1. **Catalog Seeding**: All 14 application tables currently contain 0 rows. To populate the precomputed satellite catalog, run the seed script:
   ```bash
   python scripts/refresh_catalog.py --seed
   ```
2. **RLS Application**: When ready for direct frontend / Supabase JS client access, apply `deploy/supabase_rls.sql` after adding helper functions to prevent recursion on `org_memberships`.
