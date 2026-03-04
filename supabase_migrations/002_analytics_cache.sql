-- Migration 002: Analytics Cache & Historical Data
-- Ajoute les tables pour le cache des stats quotidiennes et les analytics

-- Table daily_stats - Cache matérialisé pour performance
CREATE TABLE IF NOT EXISTS daily_stats (
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    colis_scanned INTEGER DEFAULT 0,
    colis_delivered INTEGER DEFAULT 0,
    colis_failed INTEGER DEFAULT 0,
    tournees_completed INTEGER DEFAULT 0,
    active_livreurs INTEGER DEFAULT 0,
    total_distance_m INTEGER DEFAULT 0,
    avg_delivery_duration_minutes INTEGER DEFAULT 0,
    PRIMARY KEY (tenant_id, date)
);

-- Indexes for analytics queries
CREATE INDEX idx_daily_stats_tenant_date ON daily_stats(tenant_id, date DESC);
CREATE INDEX idx_daily_stats_date ON daily_stats(date DESC);

-- Function to update daily stats (called by triggers or scheduled job)
CREATE OR REPLACE FUNCTION update_daily_stats()
RETURNS TRIGGER AS $$
DECLARE
    today_date DATE := CURRENT_DATE;
    tenant UUID := NEW.tenant_id;
BEGIN
    INSERT INTO daily_stats (tenant_id, date, colis_scanned, colis_delivered, colis_failed)
    VALUES (
        tenant,
        today_date,
        1, -- colis_scanned
        CASE WHEN NEW.statut = 'delivered' THEN 1 ELSE 0 END,
        CASE WHEN NEW.statut = 'failed' THEN 1 ELSE 0 END
    )
    ON CONFLICT (tenant_id, date) DO UPDATE SET
        colis_scanned = daily_stats.colis_scanned + 1,
        colis_delivered = daily_stats.colis_delivered +
            CASE WHEN NEW.statut = 'delivered' THEN 1 ELSE 0 END,
        colis_failed = daily_stats.colis_failed +
            CASE WHEN NEW.statut = 'failed' THEN 1 ELSE 0 END;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger on colis insert/update to update stats
DROP TRIGGER IF EXISTS trigger_update_daily_stats ON colis;
CREATE TRIGGER trigger_update_daily_stats
    AFTER INSERT OR UPDATE OF statut ON colis
    FOR EACH ROW
    EXECUTE FUNCTION update_daily_stats();

-- Comment
COMMENT ON TABLE daily_stats IS 'Materialized cache for daily analytics - updated by triggers';
COMMENT ON FUNCTION update_daily_stats IS 'Trigger function to maintain daily_stats cache';
