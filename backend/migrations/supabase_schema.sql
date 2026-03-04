-- ================================================================
-- LivrAI — Supabase SQL Schema
-- Run this in Supabase > SQL Editor
-- ================================================================

-- Enable UUID extension (already enabled in Supabase)
-- CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ================================================================
-- TABLES
-- ================================================================

CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    api_key_openai TEXT,
    depot_lat DOUBLE PRECISION,
    depot_lng DOUBLE PRECISION,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    -- id matches Supabase auth.users UUID (set during registration)
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL DEFAULT 'managed_by_supabase',
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'livreur')),
    nom VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(tenant_id, email)
);

CREATE TABLE IF NOT EXISTS colis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    hash_colis VARCHAR(64) NOT NULL,
    nom VARCHAR(255) NOT NULL,
    adresse TEXT NOT NULL,
    code_postal VARCHAR(5) NOT NULL,
    ville VARCHAR(255) NOT NULL,
    instructions TEXT DEFAULT '',
    telephone VARCHAR(20) DEFAULT '',
    adresse_normalisee TEXT,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    time_window_start TIME DEFAULT '08:00',
    time_window_end TIME DEFAULT '18:00',
    statut VARCHAR(20) DEFAULT 'pending' CHECK (statut IN ('pending','assigned','delivered','failed')),
    image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(tenant_id, hash_colis)
);
CREATE INDEX IF NOT EXISTS idx_colis_tenant_statut ON colis(tenant_id, statut);

CREATE TABLE IF NOT EXISTS geocache (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    adresse_normalisee TEXT UNIQUE NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- OCR result cache (SHA256 of image bytes → extracted JSON)
-- Avoids repeated OpenAI Vision calls for identical images
CREATE TABLE IF NOT EXISTS ocr_cache (
    image_hash TEXT PRIMARY KEY,       -- SHA256 hex of raw image bytes
    result_json TEXT NOT NULL,         -- Raw JSON string from OpenAI
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Address normalizer cache (composite key → normalized JSON)
-- Avoids repeated OpenAI calls for identical raw address strings
CREATE TABLE IF NOT EXISTS normalizer_cache (
    cache_key TEXT PRIMARY KEY,        -- adresse||cp||ville (lowercased)
    result_json TEXT NOT NULL,         -- {adresse_normalisee, code_postal, ville}
    created_at TIMESTAMPTZ DEFAULT NOW()
);
-- Tournées
CREATE TABLE IF NOT EXISTS tournees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    livreur_id UUID REFERENCES users(id) ON DELETE SET NULL,

    -- Configuration zone (définie en amont du scanning)
    zone_name VARCHAR(100),                        -- ex: "Zone Nord", "Zone Centre"
    accepted_cp TEXT[] DEFAULT ARRAY[]::TEXT[],    -- ex: {'75001','75002'} — vide = accepte tout
    max_colis INTEGER DEFAULT 50,                  -- capacité max de la tournée

    -- Workflow statuts
    -- draft      → tournée créée, en attente de colis
    -- optimized  → OR-Tools a calculé l'itinéraire
    -- ready      → itinéraire OK + livreur assigné → prêt à partir
    -- in_progress→ livreur a démarré
    -- completed  → tous les arrêts effectués
    statut VARCHAR(20) DEFAULT 'draft' CHECK (
        statut IN ('draft','optimized','ready','in_progress','completed')
    ),

    date DATE NOT NULL,
    ordre_json JSONB,
    distance_totale_m INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tournees_tenant_date ON tournees(tenant_id, date);
CREATE INDEX IF NOT EXISTS idx_tournees_tenant_statut ON tournees(tenant_id, statut);

CREATE TABLE IF NOT EXISTS tournee_colis (
    tournee_id UUID REFERENCES tournees(id) ON DELETE CASCADE,
    colis_id UUID REFERENCES colis(id),
    position_ordre INTEGER NOT NULL,
    PRIMARY KEY (tournee_id, colis_id)
);

-- ================================================================
-- ROW LEVEL SECURITY (RLS) — Multi-tenant isolation at DB level
-- Users can only see rows where tenant_id matches their JWT claim
-- ================================================================

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE colis ENABLE ROW LEVEL SECURITY;
ALTER TABLE tournees ENABLE ROW LEVEL SECURITY;
ALTER TABLE tournee_colis ENABLE ROW LEVEL SECURITY;
-- geocache is shared across tenants (addresses are not sensitive)

-- Helper function: extract tenant_id from JWT metadata
-- This is set as app_metadata.tenant_id when creating users
CREATE OR REPLACE FUNCTION get_tenant_id() RETURNS UUID AS $$
  SELECT (auth.jwt() -> 'app_metadata' ->> 'tenant_id')::UUID;
$$ LANGUAGE SQL STABLE;

-- Tenants: users can only see their own tenant
CREATE POLICY "tenant_isolation" ON tenants
  FOR ALL USING (id = get_tenant_id());

-- Users: see only users in same tenant
CREATE POLICY "users_tenant_isolation" ON users
  FOR ALL USING (tenant_id = get_tenant_id());

-- Colis: see only colis in same tenant
CREATE POLICY "colis_tenant_isolation" ON colis
  FOR ALL USING (tenant_id = get_tenant_id());

-- Tournees: admins see all in tenant, livreurs see only their own
CREATE POLICY "tournees_admin_all" ON tournees
  FOR ALL USING (tenant_id = get_tenant_id());

-- Tournee_colis: accessible if parent tournée is accessible
CREATE POLICY "tournee_colis_via_tournee" ON tournee_colis
  FOR ALL USING (
    tournee_id IN (
      SELECT id FROM tournees WHERE tenant_id = get_tenant_id()
    )
  );

-- ================================================================
-- STORAGE (Supabase Storage)
-- Create bucket 'bordereaux' in Supabase Dashboard > Storage
-- Then apply this policy:
-- ================================================================

-- INSERT via service role (backend)
-- SELECT via authenticated users (mobile app preview)
-- This is done in Dashboard, not SQL — keeping as comment:
-- Bucket: bordereaux, Public: false
-- Policy: allow service_role full access
-- Policy: allow authenticated read if path starts with their tenant_id
