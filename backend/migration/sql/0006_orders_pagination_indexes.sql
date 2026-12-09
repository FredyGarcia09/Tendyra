CREATE INDEX IF NOT EXISTS idx_orders_tenant_created_id_desc
    ON orders (tenant_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_status_created_id_desc
    ON orders (tenant_id, status, created_at DESC, id DESC);
