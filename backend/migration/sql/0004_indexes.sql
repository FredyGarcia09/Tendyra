-- products
CREATE INDEX idx_products_tenant_id_desc ON products (tenant_id, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_products_tenant_updated ON products (tenant_id, updated_at, id);
CREATE INDEX idx_products_search ON products USING gin (search);
CREATE INDEX idx_products_name_trgm ON products USING gin (name gin_trgm_ops);
CREATE INDEX idx_products_tenant_category ON products (tenant_id, category_id);
CREATE INDEX idx_products_category ON products (category_id);
CREATE INDEX idx_products_low_stock ON products (tenant_id)
    WHERE track_stock AND stock_qty <= low_stock_threshold;

-- orders
CREATE INDEX idx_orders_tenant_status_created ON orders (tenant_id, status, created_at DESC);
CREATE INDEX idx_orders_tenant_id_desc ON orders (tenant_id, id DESC);
CREATE INDEX idx_orders_tenant_placed ON orders (tenant_id, placed_at DESC) WHERE status <> 'cancelled';
CREATE INDEX idx_orders_customer ON orders (customer_id);
CREATE INDEX idx_order_items_order ON order_items (order_id);
CREATE INDEX idx_order_items_tenant ON order_items (tenant_id);
CREATE INDEX idx_order_items_product ON order_items (product_id);

-- movements
CREATE INDEX idx_movements_tenant_product_created ON inventory_movements (tenant_id, product_id, created_at DESC);
CREATE INDEX idx_movements_product ON inventory_movements (product_id);
CREATE INDEX idx_movements_order ON inventory_movements (order_id);

-- audit
CREATE INDEX idx_audit_changed_brin ON audit_log USING brin (changed_at);
CREATE INDEX idx_audit_tenant_table_record ON audit_log (tenant_id, table_name, record_id);

-- ai
CREATE INDEX idx_ai_messages_conv_created ON ai_messages (conversation_id, created_at);
CREATE INDEX idx_ai_messages_tenant ON ai_messages (tenant_id);
CREATE INDEX idx_ai_conversations_tenant ON ai_conversations (tenant_id);
CREATE INDEX idx_ai_conversations_customer ON ai_conversations (customer_id);

-- auth / misc FKs
CREATE INDEX idx_users_tenant ON users (tenant_id);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens (user_id);
CREATE INDEX idx_refresh_tokens_family ON refresh_tokens (family_id);
