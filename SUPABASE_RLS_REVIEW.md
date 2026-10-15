# Sputnik Centinela — Live Supabase RLS Review & Security Assessment

**Project**: Sputnik Centinela  
**Target Environment**: Supabase PostgreSQL (Session Pooler: `aws-0-ap-south-1.pooler.supabase.com:5432`)  
**Assessment Date**: 2026-10-16  
**Status**: Comprehensive Live Audit Completed  
**Recommendation**: **`EDIT SCRIPT BEFORE APPLYING`**  

---

## Executive Summary

A comprehensive security and architectural audit was performed on the existing database policies, live PostgreSQL catalog state, and `deploy/supabase_rls.sql`.

* **Current Live Database State**: All 14 application tables and `alembic_version` have RLS enabled (`relrowsecurity = True`), with **zero policies** currently active in `pg_policy`.
* **Privilege State**: The tables are owned by `postgres`. Roles `anon`, `authenticated`, and `service_role` currently hold only base catalog privileges (`REFERENCES, TRIGGER, TRUNCATE`) and have **no `SELECT, INSERT, UPDATE, DELETE` grants**. As a result, the Supabase Data API (PostgREST) currently denies all direct-client access by default (table-level permission denial).
* **Policy Review of `deploy/supabase_rls.sql`**: The script is well-intentioned but contains **several critical flaws**:
  1. **Infinite Recursion Risk**: The policy on `org_memberships` queries `org_memberships` within its `USING` clause, which triggers recursive RLS evaluation in PostgreSQL.
  2. **Overly Broad Write Privileges on `fleet_items`**: The `FOR ALL` policy allows members with `viewer` role to insert, update, or delete organization fleet items, bypassing FastAPI's role check (`operator` required), and lacks `WITH CHECK` validation.
  3. **Missing `WITH CHECK` on `spacecraft` UPDATE**: Allows updating existing spacecraft records without validating that the new `org_id` remains within an authorized tenant.
  4. **Direct INSERT on `data_imports`**: Bypasses FastAPI file validation, hash checks, antivirus, and background worker job queuing.
  5. **Missing SQL GRANTs**: `deploy/supabase_rls.sql` creates policies but never grants `SELECT/INSERT/UPDATE/DELETE` to `authenticated` or `anon`. Applying it as-is would leave direct clients unable to query permitted tables.

---

## 1. Architectural Model: FastAPI vs. Supabase Data API

Understanding the boundary between FastAPI and the Supabase Data API is vital:

```
+-----------------------------------------------------------------------------------------+
|                                    CLIENT (Browser / UI)                                |
+-----------------------------------------------------------------------------------------+
       |                                                               |
       | (Primary / Production Path)                                   | (Direct Supabase API)
       v                                                               v
+------------------------------------+                         +--------------------------+
|       FastAPI Backend Service      |                         |    Supabase Data API     |
|   (Render Web Service / Worker)    |                         |   (PostgREST / Realtime) |
|                                    |                         +--------------------------+
| - ES256 Asymmetric JWT Validation  |                                      |
| - Tenant Isolation (RBAC)          |                                      |
| - Astrodynamics Physics Engine     |                                      |
| - Antivirus & File Validation      |                                      v
| - Worker Job Queue Scheduling      |                         +--------------------------+
| - Mandatory Audit Trail Logging    |                         |   PostgreSQL Database    |
| - Connects as 'postgres'           |                         |   - Table-Level GRANTs   |
+------------------------------------+                         |   - Row-Level Security   |
       |                                                       |   - auth.uid() Casting   |
       +------------------------------------------------------>|                          |
               (Full Privileges / Bypasses RLS)                +--------------------------+
```

1. **Primary Operational Path (FastAPI Backend)**:
   * The frontend ([`deploy/static/app.js`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/deploy/static/app.js)) communicates with `/api/...` endpoints on the FastAPI server.
   * FastAPI connects to PostgreSQL via SQLAlchemy using backend credentials (`postgres` user / Session Pooler), bypassing RLS.
   * FastAPI dependencies ([`src/centinela/auth/dependencies.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/auth/dependencies.py)) strictly enforce multi-tenant isolation, role checks (`owner`, `operator`, `viewer`), and create tamper-evident logs via `audit_service.log()`.

2. **Direct Supabase Data API (PostgREST / Realtime)**:
   * Used if frontend clients connect directly to Supabase (`supabase-js`) for real-time telemetry or subscriptions.
   * RLS policies and table grants serve as **defense-in-depth**, ensuring that direct client connections can never cross tenant boundaries or escalate privileges.

---

## 2. Live PostgreSQL Policy & Catalog State

A read-only audit of `pg_class`, `pg_policy`, and `information_schema.table_privileges` was executed against the live Supabase instance:

* **Alembic Revision**: `8c3d6d41b363` (Confirmed)
* **RLS Status**:

| Table Name | RLS Enabled (`relrowsecurity`) | RLS Forced (`relforcerowsecurity`) | Active Policies in `pg_policy` | Current Client Grants (`anon`, `authenticated`) |
| :--- | :--- | :--- | :--- | :--- |
| `alembic_version` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `anomaly_events` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `audit_records` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `catalog_satellites` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `data_imports` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `data_sources` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `fleet_items` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `forecast_points` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `forecast_runs` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `monitoring_jobs` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `orbital_records` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `org_memberships` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `organizations` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `spacecraft` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |
| `user_profiles` | **True** | False | 0 | None (`REFERENCES, TRIGGER, TRUNCATE` only) |

> [!IMPORTANT]
> Because RLS is enabled with 0 policies and 0 table DML grants for `anon` and `authenticated`, the database is currently in a **fully locked-down state** against direct PostgREST clients. Only the backend (connecting as table owner `postgres`) can read and write data.

---

## 3. Detailed Policy Review & Least-Privilege Analysis

### 3.1. `audit_records` (Should Remain Inaccessible to Direct Clients)
* **Script State**: `ALTER TABLE audit_records ENABLE ROW LEVEL SECURITY;` with **no policies**.
* **Analysis**: `audit_records` contains security-sensitive audit trails (actor IDs, action details, IP addresses). Direct clients must never insert, update, or delete audit records.
* **Finding**: **CORRECT AS DESIGNED**. `audit_records` must remain completely inaccessible through the Data API. Audit records are created exclusively server-side by `AuditService.log()`.

### 3.2. `data_sources` (Should Remain Inaccessible to Direct Clients)
* **Script State**: `ALTER TABLE data_sources ENABLE ROW LEVEL SECURITY;` with **no policies**.
* **Analysis**: `data_sources` stores background feed configurations (CelesTrak, Space-Track, operator APIs) and health telemetry. Direct clients do not manage or poll feeds directly.
* **Finding**: **CORRECT AS DESIGNED**. `data_sources` must remain completely inaccessible through the Data API.

### 3.3. `org_memberships` (Infinite Recursion Vulnerability)
* **Existing Script Policy**:
  ```sql
  CREATE POLICY "Members can view memberships in their organizations"
      ON org_memberships FOR SELECT
      USING (
          org_id IN (
              SELECT org_id FROM org_memberships
              WHERE user_id = auth.uid()::text AND status = 'active'
          )
      );
  ```
* **Flaw**: Querying `org_memberships` inside the policy for `org_memberships` triggers recursive RLS evaluation in PostgreSQL.
* **Correction**: Create a `SECURITY DEFINER` function (e.g. `auth_active_org_ids()`) to retrieve organization IDs with elevated privileges outside RLS, OR restrict the direct policy to `user_id = auth.uid()::text`.

### 3.4. `fleet_items` (Overly Broad Write & Privilege Elevation)
* **Existing Script Policy**:
  ```sql
  CREATE POLICY "Users can manage their personal or org fleet items"
      ON fleet_items FOR ALL
      USING (
          user_id = auth.uid()::text OR
          org_id IN (
              SELECT org_id FROM org_memberships
              WHERE user_id = auth.uid()::text AND status = 'active'
          )
      );
  ```
* **Flaws**:
  1. `FOR ALL` allows any active member (including `viewer` role) to insert, update, or delete organization fleet items. In FastAPI, managing organization fleet items requires the `operator` role.
  2. Lacks `WITH CHECK`, allowing clients to forge `user_id` or `org_id` on insert.
* **Correction**: Split into separate `SELECT`, `INSERT`, and `DELETE` policies for personal vs. organization fleet items, enforcing `operator`/`owner` roles on organization writes.

### 3.5. `spacecraft` (Missing `WITH CHECK` on UPDATE)
* **Existing Script Policy**:
  ```sql
  CREATE POLICY "Operators and Owners can update spacecraft in their organization"
      ON spacecraft FOR UPDATE
      USING (
          org_id IN (
              SELECT org_id FROM org_memberships
              WHERE user_id = auth.uid()::text
              AND role IN ('owner', 'operator')
              AND status = 'active'
          )
      );
  ```
* **Flaw**: Without a `WITH CHECK` clause on `UPDATE`, an operator could update `org_id = 'victim_org_id'`, transferring spacecraft to another organization.
* **Correction**: Add explicit `WITH CHECK` mirroring the `USING` clause.

### 3.6. `data_imports` (Unvalidated Direct INSERT)
* **Existing Script Policy**: Grants `INSERT` to operators and owners.
* **Flaw**: Direct inserts into `data_imports` bypass FastAPI's file parsing, format detection, antivirus checks, and asynchronous worker queue scheduling (`monitoring_jobs`).
* **Correction**: `data_imports` should be **SELECT-only** for clients. All imports must be submitted via `/api/v1/spacecraft/{id}/upload-orbital`.

---

## 4. Table-by-Table Action Plan

| Table Name | Recommended Action | Client Roles | Permitted Operations | Rationale |
| :--- | :--- | :--- | :--- | :--- |
| `alembic_version` | **No direct policies** | None | None | Internal schema migration tracking only. |
| `audit_records` | **No direct policies** | None | None | Tamper-proof security audit log. Server-only writes. |
| `data_sources` | **No direct policies** | None | None | Background ingestion configurations. Server-only. |
| `monitoring_jobs` | **SELECT-only policy** | `authenticated` | SELECT | Read-only job tracking. Leases and status updates managed by worker. |
| `data_imports` | **SELECT-only policy** | `authenticated` | SELECT | Read-only upload status. Inserts must go through FastAPI. |
| `catalog_satellites`| **Public SELECT policy** | `anon`, `authenticated` | SELECT | Public space-track/celestrak data. Server-only writes. |
| `orbital_records` | **Scoped SELECT policy**| `anon`, `authenticated` | SELECT | Public records for catalog; org records for member spacecraft. |
| `forecast_runs` | **Scoped SELECT policy**| `anon`, `authenticated` | SELECT | Read-only orbital forecasts. Generated by worker. |
| `forecast_points` | **Scoped SELECT policy**| `anon`, `authenticated` | SELECT | Read-only points linked to accessible forecast runs. |
| `anomaly_events` | **Scoped SELECT policy**| `anon`, `authenticated` | SELECT | Read-only events. Event review updates handled by FastAPI. |
| `organizations` | **Scoped SELECT policy**| `authenticated` | SELECT | Active members view their organizations. Creation via FastAPI. |
| `org_memberships` | **Non-recursive SELECT**| `authenticated` | SELECT | Users view their memberships. Invitation/roles via FastAPI. |
| `user_profiles` | **Self SELECT + UPDATE** | `authenticated` | SELECT, UPDATE | Users view and update own profile (`WITH CHECK`). |
| `spacecraft` | **Org CRUD (with CHECK)**| `authenticated` | SELECT, INSERT, UPDATE, DELETE | Owner/operator role check + mandatory `WITH CHECK`. |
| `fleet_items` | **Split Personal/Org** | `authenticated` | SELECT, INSERT, DELETE | Operators/owners manage org fleet; users manage personal fleet. |

---

## 5. Storage Policy Review (Supabase Storage)

* **Current Implementation**:
  * Files are stored in the private bucket `centinela-private-uploads`.
  * Keys follow the format: `org_{org_id}/sc_{spacecraft_id}/{uuid}.{ext}`.
  * Uploads and downloads are mediated by FastAPI ([`src/centinela/api/v1/storage.py`](file:///home/krisvarish/Kris/Python_Projects/sputnik-centinela/src/centinela/api/v1/storage.py)), which checks path traversal and validates organization membership before generating signed URLs or streaming bytes.
* **Storage Recommendation**:
  * Keep the bucket `centinela-private-uploads` **private**.
  * Do not create public storage policies.
  * Direct client uploads should remain disabled so all uploaded files undergo server-side format verification (TLE, OEM, SP3, CSV) and background queue registration.

---

## 6. Exact Proposed SQL Changes (`deploy/supabase_rls_v2.sql`)

Below is the hardened, production-ready replacement for `deploy/supabase_rls.sql`.

> [!NOTE]
> **This SQL is proposed for review only and has NOT been executed.**

```sql
-- =============================================================================
-- Sputnik Centinela - Hardened Supabase RLS & Privilege Setup (v2)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Helper Functions (SECURITY DEFINER to prevent policy recursion)
-- -----------------------------------------------------------------------------

-- Returns active organization IDs for the current authenticated user
CREATE OR REPLACE FUNCTION auth_user_active_org_ids()
RETURNS TABLE (org_id VARCHAR)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT m.org_id
    FROM org_memberships m
    WHERE m.user_id = auth.uid()::text
      AND m.status = 'active';
$$;

-- Returns organization IDs where the user has owner or operator role
CREATE OR REPLACE FUNCTION auth_user_operator_org_ids()
RETURNS TABLE (org_id VARCHAR)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT m.org_id
    FROM org_memberships m
    WHERE m.user_id = auth.uid()::text
      AND m.role IN ('owner', 'operator')
      AND m.status = 'active';
$$;

-- Returns organization IDs where the user is an owner
CREATE OR REPLACE FUNCTION auth_user_owner_org_ids()
RETURNS TABLE (org_id VARCHAR)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT m.org_id
    FROM org_memberships m
    WHERE m.user_id = auth.uid()::text
      AND m.role = 'owner'
      AND m.status = 'active';
$$;

-- -----------------------------------------------------------------------------
-- 2. Enable RLS on all 14 application tables + alembic_version
-- -----------------------------------------------------------------------------
ALTER TABLE alembic_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE spacecraft ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE orbital_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE forecast_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE forecast_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE anomaly_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE fleet_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_satellites ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 3. Revoke all privileges from anon/authenticated on backend-only tables
-- -----------------------------------------------------------------------------
REVOKE ALL ON alembic_version FROM anon, authenticated;
REVOKE ALL ON audit_records FROM anon, authenticated;
REVOKE ALL ON data_sources FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Public Catalog (Read-Only)
-- -----------------------------------------------------------------------------
GRANT SELECT ON catalog_satellites TO anon, authenticated;

CREATE POLICY "Public catalog is readable by everyone"
    ON catalog_satellites FOR SELECT
    USING (true);

-- -----------------------------------------------------------------------------
-- 5. User Profiles
-- -----------------------------------------------------------------------------
GRANT SELECT, UPDATE ON user_profiles TO authenticated;

CREATE POLICY "Users can view their own profile"
    ON user_profiles FOR SELECT
    USING (id = auth.uid()::text);

CREATE POLICY "Users can update their own profile"
    ON user_profiles FOR UPDATE
    USING (id = auth.uid()::text)
    WITH CHECK (id = auth.uid()::text);

-- -----------------------------------------------------------------------------
-- 6. Organizations & Memberships (Non-recursive)
-- -----------------------------------------------------------------------------
GRANT SELECT ON organizations TO authenticated;
GRANT SELECT ON org_memberships TO authenticated;

CREATE POLICY "Members can view their organizations"
    ON organizations FOR SELECT
    USING (id IN (SELECT auth_user_active_org_ids()));

CREATE POLICY "Users can view their own memberships"
    ON org_memberships FOR SELECT
    USING (user_id = auth.uid()::text OR org_id IN (SELECT auth_user_active_org_ids()));

-- -----------------------------------------------------------------------------
-- 7. Spacecraft (With strict WITH CHECK)
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON spacecraft TO authenticated;

CREATE POLICY "Members can view organization spacecraft"
    ON spacecraft FOR SELECT
    USING (org_id IN (SELECT auth_user_active_org_ids()));

CREATE POLICY "Operators can create spacecraft"
    ON spacecraft FOR INSERT
    WITH CHECK (org_id IN (SELECT auth_user_operator_org_ids()));

CREATE POLICY "Operators can update spacecraft"
    ON spacecraft FOR UPDATE
    USING (org_id IN (SELECT auth_user_operator_org_ids()))
    WITH CHECK (org_id IN (SELECT auth_user_operator_org_ids()));

CREATE POLICY "Owners can delete spacecraft"
    ON spacecraft FOR DELETE
    USING (org_id IN (SELECT auth_user_owner_org_ids()));

-- -----------------------------------------------------------------------------
-- 8. Data Imports & Monitoring Jobs (SELECT-Only for clients)
-- -----------------------------------------------------------------------------
GRANT SELECT ON data_imports TO authenticated;
GRANT SELECT ON monitoring_jobs TO authenticated;

CREATE POLICY "Members can view organization imports"
    ON data_imports FOR SELECT
    USING (org_id IN (SELECT auth_user_active_org_ids()));

CREATE POLICY "Members can view organization jobs"
    ON monitoring_jobs FOR SELECT
    USING (org_id IN (SELECT auth_user_active_org_ids()));

-- -----------------------------------------------------------------------------
-- 9. Orbital Records, Forecasts & Anomaly Events (Public or Org Scoped)
-- -----------------------------------------------------------------------------
GRANT SELECT ON orbital_records TO anon, authenticated;
GRANT SELECT ON forecast_runs TO anon, authenticated;
GRANT SELECT ON forecast_points TO anon, authenticated;
GRANT SELECT ON anomaly_events TO anon, authenticated;

CREATE POLICY "View orbital records"
    ON orbital_records FOR SELECT
    USING (
        (catalog_satellite_id IS NOT NULL) OR
        (spacecraft_id IN (
            SELECT s.id FROM spacecraft s
            WHERE s.org_id IN (SELECT auth_user_active_org_ids())
        ))
    );

CREATE POLICY "View forecast runs"
    ON forecast_runs FOR SELECT
    USING (
        (catalog_satellite_id IS NOT NULL) OR
        (spacecraft_id IN (
            SELECT s.id FROM spacecraft s
            WHERE s.org_id IN (SELECT auth_user_active_org_ids())
        ))
    );

CREATE POLICY "View forecast points"
    ON forecast_points FOR SELECT
    USING (
        forecast_run_id IN (SELECT id FROM forecast_runs)
    );

CREATE POLICY "View anomaly events"
    ON anomaly_events FOR SELECT
    USING (
        (catalog_satellite_id IS NOT NULL) OR
        (spacecraft_id IN (
            SELECT s.id FROM spacecraft s
            WHERE s.org_id IN (SELECT auth_user_active_org_ids())
        ))
    );

-- -----------------------------------------------------------------------------
-- 10. Fleet Items (Personal vs Org Separation with RBAC)
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT, DELETE ON fleet_items TO authenticated;

-- SELECT: personal items or active organization items
CREATE POLICY "View fleet items"
    ON fleet_items FOR SELECT
    USING (
        (user_id = auth.uid()::text) OR
        (org_id IN (SELECT auth_user_active_org_ids()))
    );

-- INSERT Personal: user_id must match auth.uid(), org_id must be null
CREATE POLICY "Insert personal fleet item"
    ON fleet_items FOR INSERT
    WITH CHECK (
        user_id = auth.uid()::text AND org_id IS NULL
    );

-- INSERT Org: caller must be operator/owner, user_id must be null
CREATE POLICY "Insert organization fleet item"
    ON fleet_items FOR INSERT
    WITH CHECK (
        org_id IN (SELECT auth_user_operator_org_ids()) AND user_id IS NULL
    );

-- DELETE Personal: user owns the item
CREATE POLICY "Delete personal fleet item"
    ON fleet_items FOR DELETE
    USING (
        user_id = auth.uid()::text AND org_id IS NULL
    );

-- DELETE Org: caller is operator/owner of the organization
CREATE POLICY "Delete organization fleet item"
    ON fleet_items FOR DELETE
    USING (
        org_id IN (SELECT auth_user_operator_org_ids())
    );
```

---

## 7. Verification Summary

* **Frontend Code**: Completely untouched.
* **Database Schema / Migrations**: Untouched (Revision remains `8c3d6d41b363`).
* **Live Policies / Grants**: No policies or grants were added, modified, or executed.
* **Git Status**: Clean working tree (no staged files, no commits, no pushes).
