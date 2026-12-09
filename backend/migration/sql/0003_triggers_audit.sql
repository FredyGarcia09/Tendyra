CREATE FUNCTION fn_set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_tenants_updated_at BEFORE UPDATE ON tenants
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
CREATE TRIGGER trg_categories_updated_at BEFORE UPDATE ON categories
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
CREATE TRIGGER trg_customers_updated_at BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
CREATE TRIGGER trg_ai_conversations_updated_at BEFORE UPDATE ON ai_conversations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Audit: excludes password_hash and search from the stored jsonb.
CREATE FUNCTION fn_audit() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_old   jsonb;
    v_new   jsonb;
    v_actor uuid := nullif(current_setting('app.user_id', true), '')::uuid;
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        v_old := to_jsonb(OLD) - 'password_hash' - 'search';
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        v_new := to_jsonb(NEW) - 'password_hash' - 'search';
    END IF;
    INSERT INTO audit_log (tenant_id, table_name, record_id, action, actor_user_id, old_data, new_data)
    VALUES (
        (coalesce(v_new, v_old) ->> 'tenant_id')::uuid,
        TG_TABLE_NAME, (coalesce(v_new, v_old) ->> 'id')::uuid, TG_OP, v_actor, v_old, v_new
    );
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_products_audit AFTER INSERT OR UPDATE OR DELETE ON products
    FOR EACH ROW EXECUTE FUNCTION fn_audit();
CREATE TRIGGER trg_orders_audit AFTER INSERT OR UPDATE OR DELETE ON orders
    FOR EACH ROW EXECUTE FUNCTION fn_audit();
CREATE TRIGGER trg_users_audit AFTER INSERT OR UPDATE OR DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION fn_audit();
CREATE TRIGGER trg_categories_audit AFTER INSERT OR UPDATE OR DELETE ON categories
    FOR EACH ROW EXECUTE FUNCTION fn_audit();

-- Inventory: apply movement to products.stock_qty; block negative stock except sale_offline.
CREATE FUNCTION fn_apply_inventory_movement() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_stock int;
    v_track boolean;
BEGIN
    UPDATE products
       SET stock_qty = stock_qty + NEW.qty_delta
     WHERE id = NEW.product_id AND tenant_id = NEW.tenant_id
    RETURNING stock_qty, track_stock INTO v_stock, v_track;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'product_not_found' USING ERRCODE = 'TD002';
    END IF;

    IF v_track AND NEW.qty_delta < 0 AND v_stock < 0 AND NEW.reason <> 'sale_offline' THEN
        RAISE EXCEPTION 'insufficient_stock' USING ERRCODE = 'TD001';
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_apply_inventory_movement AFTER INSERT ON inventory_movements
    FOR EACH ROW EXECUTE FUNCTION fn_apply_inventory_movement();
