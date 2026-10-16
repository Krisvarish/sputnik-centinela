-- =============================================================================
-- Sputnik Centinela - Hardened Supabase RLS & Access Control Script (v2)
-- =============================================================================
--
-- ARCHITECTURAL CONTEXT & ACCESS-CONTROL MODEL:
-- ---------------------------------------------
-- 1. FastAPI is the application's sole authoritative data gateway.
-- 2. The client frontend (deploy/static/app.js) communicates exclusively with
--    FastAPI /api/* endpoints. It does NOT query tables directly through
--    Supabase PostgREST.
-- 3. FastAPI connects to PostgreSQL as the database owner ('postgres') via the
--    connection pooler, which bypasses Row-Level Security (relforcerowsecurity=false).
-- 4. FastAPI strictly enforces tenant isolation, role hierarchy (owner, operator,
--    viewer), file validation, antivirus scanning, background job scheduling,
--    and tamper-evident audit logging (audit_service.log) in application code.
-- 5. Therefore, direct Supabase Data API (PostgREST) access by 'anon' and
--    'authenticated' is NOT required by the application.
-- 6. In accordance with the principle of least privilege and defense-in-depth,
--    this script establishes a strict DENY-BY-DEFAULT database posture:
--    - RLS is enabled on all 14 application tables and alembic_version.
--    - Zero permissive policies are created for direct clients.
--    - All table, sequence, and routine privileges are revoked from 'anon' and
--      'authenticated'.
--    - Default privileges in schema public are altered to prevent future tables
--      from automatically granting access to 'anon' or 'authenticated'.
--    - Any previously created draft policies or recursive helper functions are
--      cleanly and idempotently removed.
--
-- EXECUTION ASSUMPTIONS & ROLE:
-- -----------------------------
-- - Required execution role: 'postgres' or 'supabase_admin' (database owner / superuser).
-- - Target database: Supabase PostgreSQL instance (or local PostgreSQL 16+).
-- - Idempotency: Fully idempotent. Safe to run repeatedly without state corruption.
-- =============================================================================

-- Ensure current session uses public schema explicitly
SET search_path = public;

-- -----------------------------------------------------------------------------
-- 1. Ensure Standard Supabase Roles Exist (Environment Portability)
-- -----------------------------------------------------------------------------
-- In Supabase production, these roles already exist.
-- In local PostgreSQL 16 test containers or CI pipelines, this ensures the
-- script executes seamlessly without 'role does not exist' errors.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role NOLOGIN;
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. Idempotent Cleanup of Legacy / Draft Policies and Helper Functions
-- -----------------------------------------------------------------------------
-- Clean up any policies that may have been created by previous draft scripts
-- (such as deploy/supabase_rls.sql), preventing recursion bugs, unauthorized
-- mutations, and privilege escalation vulnerabilities.

DROP POLICY IF EXISTS "Public catalog is readable by everyone" ON catalog_satellites;
DROP POLICY IF EXISTS "Users can view their own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON user_profiles;
DROP POLICY IF EXISTS "Members can view their organizations" ON organizations;
DROP POLICY IF EXISTS "Members can view memberships in their organizations" ON org_memberships;
DROP POLICY IF EXISTS "Users can view their own memberships" ON org_memberships;
DROP POLICY IF EXISTS "Users can view spacecraft owned by their organization" ON spacecraft;
DROP POLICY IF EXISTS "Members can view organization spacecraft" ON spacecraft;
DROP POLICY IF EXISTS "Operators and Owners can create spacecraft in their organization" ON spacecraft;
DROP POLICY IF EXISTS "Operators can create spacecraft" ON spacecraft;
DROP POLICY IF EXISTS "Operators and Owners can update spacecraft in their organization" ON spacecraft;
DROP POLICY IF EXISTS "Operators can update spacecraft" ON spacecraft;
DROP POLICY IF EXISTS "Only Owners can delete spacecraft" ON spacecraft;
DROP POLICY IF EXISTS "Owners can delete spacecraft" ON spacecraft;
DROP POLICY IF EXISTS "Users can view data imports for their organization" ON data_imports;
DROP POLICY IF EXISTS "Members can view organization imports" ON data_imports;
DROP POLICY IF EXISTS "Operators and Owners can create data imports" ON data_imports;
DROP POLICY IF EXISTS "Users can view orbital records for accessible spacecraft" ON orbital_records;
DROP POLICY IF EXISTS "View orbital records" ON orbital_records;
DROP POLICY IF EXISTS "Users can view forecasts for accessible spacecraft" ON forecast_runs;
DROP POLICY IF EXISTS "View forecast runs" ON forecast_runs;
DROP POLICY IF EXISTS "Users can view forecast points for accessible runs" ON forecast_points;
DROP POLICY IF EXISTS "View forecast points" ON forecast_points;
DROP POLICY IF EXISTS "Users can view anomaly events for accessible spacecraft" ON anomaly_events;
DROP POLICY IF EXISTS "View anomaly events" ON anomaly_events;
DROP POLICY IF EXISTS "Users can view monitoring jobs for their organization" ON monitoring_jobs;
DROP POLICY IF EXISTS "Members can view organization jobs" ON monitoring_jobs;
DROP POLICY IF EXISTS "Users can manage their personal or org fleet items" ON fleet_items;
DROP POLICY IF EXISTS "View fleet items" ON fleet_items;
DROP POLICY IF EXISTS "Insert personal fleet item" ON fleet_items;
DROP POLICY IF EXISTS "Insert organization fleet item" ON fleet_items;
DROP POLICY IF EXISTS "Delete personal fleet item" ON fleet_items;
DROP POLICY IF EXISTS "Delete organization fleet item" ON fleet_items;

-- Remove draft helper functions proposed in previous reviews
DROP FUNCTION IF EXISTS auth_user_active_org_ids();
DROP FUNCTION IF EXISTS auth_user_operator_org_ids();
DROP FUNCTION IF EXISTS auth_user_owner_org_ids();

-- -----------------------------------------------------------------------------
-- 3. Enable Row-Level Security on All Application Tables + alembic_version
-- -----------------------------------------------------------------------------
-- In PostgreSQL, when RLS is enabled on a table with zero permissive policies,
-- non-owner / non-bypassrls roles (anon, authenticated) are completely denied.
-- The backend owner ('postgres') retains full access because relforcerowsecurity
-- remains false.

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
-- 4. Explicit Revocation of Privileges from anon and authenticated Roles
-- -----------------------------------------------------------------------------
-- Defense-in-depth: Even before RLS evaluation, revoke all table-level DML
-- (SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER) on all
-- application tables from PostgREST public client roles.

REVOKE ALL ON TABLE alembic_version FROM anon, authenticated;
REVOKE ALL ON TABLE user_profiles FROM anon, authenticated;
REVOKE ALL ON TABLE organizations FROM anon, authenticated;
REVOKE ALL ON TABLE org_memberships FROM anon, authenticated;
REVOKE ALL ON TABLE spacecraft FROM anon, authenticated;
REVOKE ALL ON TABLE data_sources FROM anon, authenticated;
REVOKE ALL ON TABLE data_imports FROM anon, authenticated;
REVOKE ALL ON TABLE orbital_records FROM anon, authenticated;
REVOKE ALL ON TABLE forecast_runs FROM anon, authenticated;
REVOKE ALL ON TABLE forecast_points FROM anon, authenticated;
REVOKE ALL ON TABLE anomaly_events FROM anon, authenticated;
REVOKE ALL ON TABLE monitoring_jobs FROM anon, authenticated;
REVOKE ALL ON TABLE fleet_items FROM anon, authenticated;
REVOKE ALL ON TABLE audit_records FROM anon, authenticated;
REVOKE ALL ON TABLE catalog_satellites FROM anon, authenticated;

-- Schema-level revocations on sequences and routines
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. Harden Default Privileges for Future Tables, Sequences & Routines
-- -----------------------------------------------------------------------------
-- Protect future Alembic migrations: ensure newly created tables or sequences
-- do NOT automatically grant permissions to 'anon' or 'authenticated'.

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON ROUTINES FROM anon, authenticated;

DO $$
BEGIN
    -- Isolate 'postgres' role default privilege alteration
    BEGIN
        IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'postgres') THEN
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON ROUTINES FROM anon, authenticated;';
        END IF;
    EXCEPTION
        WHEN insufficient_privilege THEN
            NULL; -- Ignore if executing role lacks ALTER DEFAULT PRIVILEGES FOR ROLE rights
    END;

    -- Isolate 'supabase_admin' role default privilege alteration
    BEGIN
        IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'supabase_admin') THEN
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;';
            EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON ROUTINES FROM anon, authenticated;';
        END IF;
    EXCEPTION
        WHEN insufficient_privilege THEN
            NULL; -- Expected in Supabase when executing as 'postgres' rather than 'supabase_admin'
    END;
END $$;

-- -----------------------------------------------------------------------------
-- 6. Table-by-Table Architectural Access Summary & Inaccessibility Justifications
-- -----------------------------------------------------------------------------
--
-- 1. alembic_version:
--    - Direct Client Access: DENIED.
--    - Rationale: Internal schema migration state tracker. Never exposed to clients.
--
-- 2. audit_records:
--    - Direct Client Access: DENIED.
--    - Rationale: Append-only, tamper-evident audit log storing actor IDs, actions,
--      IP addresses, and sensitive resource modifications. Direct client access
--      (read or write) could allow audit trail tampering, deletion, or privacy leakage.
--      All entries are written strictly server-side by AuditService.log().
--
-- 3. data_sources:
--    - Direct Client Access: DENIED.
--    - Rationale: Ingestion source configurations (Space-Track, CelesTrak, custom feeds),
--      upstream sync schedules, and API credentials. Managed solely by backend workers.
--
-- 4. data_imports:
--    - Direct Client Access: DENIED.
--    - Rationale: Uploaded orbital data requires multi-stage server-side validation:
--      byte size limits, format detection (TLE, OEM, SP3, CSV), antivirus scanning,
--      storage placement, and transactional job enqueueing in monitoring_jobs.
--      Direct client INSERT bypasses file validation and worker scheduling, creating
--      orphaned, unprocessed records.
--
-- 5. spacecraft:
--    - Direct Client Access: DENIED.
--    - Rationale: Customer spacecraft registrations require organization operator/owner
--      role verification, coordinate frame validation, and mandatory audit logging.
--      Direct client updates would risk org_id reassignment (tenant hopping).
--
-- 6. fleet_items:
--    - Direct Client Access: DENIED.
--    - Rationale: Watchlists distinguish personal vs organization fleet items.
--      Organization items require operator role in FastAPI; personal items require
--      user ownership. Direct client access previously allowed viewers to mutate
--      team fleets. All mutations must go through /api/v1/fleet.
--
-- 7. org_memberships & organizations:
--    - Direct Client Access: DENIED.
--    - Rationale: Multi-tenant RBAC boundary. Direct SQL policies querying org_memberships
--      cause infinite recursion in PostgreSQL. Handled securely by FastAPI dependencies
--      (RequireOrgRole, verify_org_role) with no recursive DB overhead.
--
-- 8. monitoring_jobs:
--    - Direct Client Access: DENIED.
--    - Rationale: Durable distributed queue for orbital validation, ephemeris propagation,
--      and conjunction detection. Workers acquire jobs using atomic leasing. Direct
--      client writes could corrupt job states or tamper with background tasks.
--
-- 9. orbital_records, forecast_runs, forecast_points, anomaly_events:
--    - Direct Client Access: DENIED.
--    - Rationale: Physics engine outputs and historical ephemeris records computed
--      by background workers and astrodynamics services. Handled via /api/v1/satellites
--      and /api/v1/events with backend permission checks and caching.
--
-- 10. user_profiles:
--     - Direct Client Access: DENIED.
--     - Rationale: Profiles are managed and provisioned automatically via FastAPI
--       authenticated endpoints upon JWT verification (get_current_user).
--
-- 11. catalog_satellites:
--     - Direct Client Access: DENIED (in current architecture).
--     - Rationale: Public space-track/celestrak data. The frontend queries FastAPI
--       /api/catalog and /api/search endpoints for caching, text search, pagination,
--       and stats aggregation.
--
-- -----------------------------------------------------------------------------
-- 7. Reference Extension Pattern (Future Option)
-- -----------------------------------------------------------------------------
-- If the product architecture evolves in the future to allow direct browser
-- PostgREST reads on public catalog data, ONLY the following targeted grants
-- and policy should be applied:
--
--   -- OPTIONAL FUTURE EXTENSION:
--   -- GRANT SELECT ON catalog_satellites TO anon, authenticated;
--   -- CREATE POLICY "Public catalog is readable by everyone"
--   --     ON catalog_satellites FOR SELECT
--   --     USING (true);
--
-- =============================================================================
-- End of deploy/supabase_rls_v2.sql
-- =============================================================================
