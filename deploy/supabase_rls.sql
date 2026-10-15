-- =============================================================================
-- Sputnik Centinela - Supabase PostgreSQL Row-Level Security (RLS) Policies
-- =============================================================================
-- Run this migration in your Supabase SQL editor or via Supabase CLI to enforce
-- PostgreSQL row-level security for direct client access.

-- 1. Enable RLS on all tenant-specific and private tables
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

-- Catalog satellites are public read-only for all authenticated & anonymous users
ALTER TABLE catalog_satellites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public catalog is readable by everyone"
    ON catalog_satellites FOR SELECT
    USING (true);

-- 2. User Profiles
CREATE POLICY "Users can view their own profile"
    ON user_profiles FOR SELECT
    USING (id = auth.uid()::text);

CREATE POLICY "Users can update their own profile"
    ON user_profiles FOR UPDATE
    USING (id = auth.uid()::text);

-- 3. Organizations & Memberships
CREATE POLICY "Members can view their organizations"
    ON organizations FOR SELECT
    USING (
        id IN (
            SELECT org_id FROM org_memberships
            WHERE user_id = auth.uid()::text AND status = 'active'
        )
    );

CREATE POLICY "Members can view memberships in their organizations"
    ON org_memberships FOR SELECT
    USING (
        org_id IN (
            SELECT org_id FROM org_memberships
            WHERE user_id = auth.uid()::text AND status = 'active'
        )
    );

-- 4. Spacecraft
CREATE POLICY "Users can view spacecraft owned by their organization"
    ON spacecraft FOR SELECT
    USING (
        org_id IN (
            SELECT org_id FROM org_memberships
            WHERE user_id = auth.uid()::text AND status = 'active'
        )
    );

CREATE POLICY "Operators and Owners can create spacecraft in their organization"
    ON spacecraft FOR INSERT
    WITH CHECK (
        org_id IN (
            SELECT org_id FROM org_memberships
            WHERE user_id = auth.uid()::text
            AND role IN ('owner', 'operator')
            AND status = 'active'
        )
    );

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

CREATE POLICY "Only Owners can delete spacecraft"
    ON spacecraft FOR DELETE
    USING (
        org_id IN (
            SELECT org_id FROM org_memberships
            WHERE user_id = auth.uid()::text
            AND role = 'owner'
            AND status = 'active'
        )
    );

-- 5. Data Imports & Private Files
CREATE POLICY "Users can view data imports for their organization"
    ON data_imports FOR SELECT
    USING (
        org_id IN (
            SELECT org_id FROM org_memberships
            WHERE user_id = auth.uid()::text AND status = 'active'
        )
    );

CREATE POLICY "Operators and Owners can create data imports"
    ON data_imports FOR INSERT
    WITH CHECK (
        org_id IN (
            SELECT org_id FROM org_memberships
            WHERE user_id = auth.uid()::text
            AND role IN ('owner', 'operator')
            AND status = 'active'
        )
    );

-- 6. Orbital Records (Private Spacecraft Records)
CREATE POLICY "Users can view orbital records for accessible spacecraft"
    ON orbital_records FOR SELECT
    USING (
        (catalog_satellite_id IS NOT NULL) OR
        (spacecraft_id IN (
            SELECT s.id FROM spacecraft s
            JOIN org_memberships m ON s.org_id = m.org_id
            WHERE m.user_id = auth.uid()::text AND m.status = 'active'
        ))
    );

-- 7. Forecast Runs & Forecast Points
CREATE POLICY "Users can view forecasts for accessible spacecraft"
    ON forecast_runs FOR SELECT
    USING (
        (catalog_satellite_id IS NOT NULL) OR
        (spacecraft_id IN (
            SELECT s.id FROM spacecraft s
            JOIN org_memberships m ON s.org_id = m.org_id
            WHERE m.user_id = auth.uid()::text AND m.status = 'active'
        ))
    );

CREATE POLICY "Users can view forecast points for accessible runs"
    ON forecast_points FOR SELECT
    USING (
        forecast_run_id IN (
            SELECT id FROM forecast_runs
        )
    );

-- 8. Anomaly Events
CREATE POLICY "Users can view anomaly events for accessible spacecraft"
    ON anomaly_events FOR SELECT
    USING (
        (catalog_satellite_id IS NOT NULL) OR
        (spacecraft_id IN (
            SELECT s.id FROM spacecraft s
            JOIN org_memberships m ON s.org_id = m.org_id
            WHERE m.user_id = auth.uid()::text AND m.status = 'active'
        ))
    );

-- 9. Monitoring Jobs
CREATE POLICY "Users can view monitoring jobs for their organization"
    ON monitoring_jobs FOR SELECT
    USING (
        org_id IN (
            SELECT org_id FROM org_memberships
            WHERE user_id = auth.uid()::text AND status = 'active'
        )
    );

-- 10. Fleet Items
CREATE POLICY "Users can manage their personal or org fleet items"
    ON fleet_items FOR ALL
    USING (
        user_id = auth.uid()::text OR
        org_id IN (
            SELECT org_id FROM org_memberships
            WHERE user_id = auth.uid()::text AND status = 'active'
        )
    );
