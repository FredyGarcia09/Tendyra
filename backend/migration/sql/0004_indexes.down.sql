DROP INDEX IF EXISTS idx_products_tenant_id_desc, idx_products_tenant_updated, idx_products_search,
    idx_products_name_trgm, idx_products_tenant_category, idx_products_category, idx_products_low_stock,
    idx_orders_tenant_status_created, idx_orders_tenant_id_desc, idx_orders_tenant_placed, idx_orders_customer,
    idx_order_items_order, idx_order_items_tenant, idx_order_items_product,
    idx_movements_tenant_product_created, idx_movements_product, idx_movements_order,
    idx_audit_changed_brin, idx_audit_tenant_table_record,
    idx_ai_messages_conv_created, idx_ai_messages_tenant,
    idx_ai_conversations_tenant, idx_ai_conversations_customer,
    idx_users_tenant, idx_refresh_tokens_user, idx_refresh_tokens_family;
