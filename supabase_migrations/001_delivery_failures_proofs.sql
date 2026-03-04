-- Migration 001: Delivery Failures & Proofs
-- Ajoute les tables pour gérer les échecs de livraison et les preuves de livraison

-- Enable UUID extension if not exists
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table delivery_failures
CREATE TABLE IF NOT EXISTS delivery_failures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    colis_id UUID REFERENCES colis(id) ON DELETE CASCADE,
    tournee_id UUID REFERENCES tournees(id) ON DELETE CASCADE,
    reason VARCHAR(50) NOT NULL CHECK (reason IN ('absent', 'wrong_address', 'damaged', 'refused', 'other')),
    details TEXT,
    photo_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_delivery_failures_colis ON delivery_failures(colis_id);
CREATE INDEX idx_delivery_failures_tournee ON delivery_failures(tournee_id);
CREATE INDEX idx_delivery_failures_reason ON delivery_failures(reason);

-- Table delivery_proofs
CREATE TABLE IF NOT EXISTS delivery_proofs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    colis_id UUID REFERENCES colis(id) ON DELETE CASCADE,
    photo_url TEXT NOT NULL,
    signature_url TEXT,
    captured_at TIMESTAMPTZ DEFAULT NOW(),
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_delivery_proofs_colis ON delivery_proofs(colis_id);
CREATE INDEX idx_delivery_proofs_captured_at ON delivery_proofs(captured_at);

-- Add columns to existing tables
ALTER TABLE colis ADD COLUMN IF NOT EXISTS failure_attempts INTEGER DEFAULT 0;
ALTER TABLE colis ADD COLUMN IF NOT EXISTS notes_admin TEXT;
ALTER TABLE colis ADD COLUMN IF NOT EXISTS last_failed_at TIMESTAMPTZ;

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS notification_enabled BOOLEAN DEFAULT TRUE;

-- Add status to colis for failed deliveries
ALTER TABLE colis ALTER COLUMN statut SET DEFAULT 'pending';
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'colis_statut_check'
          AND conrelid = 'colis'::regclass
    ) THEN
        ALTER TABLE colis ADD CONSTRAINT colis_statut_check
            CHECK (statut IN ('pending', 'assigned', 'delivered', 'failed'));
    END IF;
END
$$;

-- Comment
COMMENT ON TABLE delivery_failures IS 'Tracks failed delivery attempts with reasons and photos';
COMMENT ON TABLE delivery_proofs IS 'Stores proof of delivery photos and signatures';
