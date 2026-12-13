DROP FUNCTION IF EXISTS fn_dashboard_metrics(uuid, timestamptz, timestamptz);

DROP FUNCTION IF EXISTS fn_place_order(
    uuid, text, jsonb, text, text, text, uuid, text, boolean, timestamptz, text, text, text, text
);

-- Restore previous fn_place_order signature from 0005_order_functions.sql.
CREATE FUNCTION fn_place_order(
    p_tenant          uuid,
    p_channel         text,
    p_items           jsonb,
    p_customer_name   text DEFAULT NULL,
    p_customer_phone  text DEFAULT NULL,
    p_notes           text DEFAULT NULL,
    p_actor           uuid DEFAULT NULL,
    p_idempotency_key text DEFAULT NULL,
    p_offline         boolean DEFAULT false,
    p_placed_at       timestamptz DEFAULT now()
) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE
    v_idem_key     text := nullif(p_idempotency_key, '');
    v_offline      boolean := coalesce(p_offline, false);
    v_placed_at    timestamptz := coalesce(p_placed_at, now());
    v_order_id     uuid;
    v_number       bigint;
    v_customer_id  uuid;
    v_product_ids  uuid[];
    v_locked_cnt   integer;
    v_subtotal     bigint := 0;
    v_needs_review boolean := false;
    v_reason       text := CASE WHEN v_offline THEN 'sale_offline' ELSE 'sale' END;
BEGIN
    IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'empty_order_items' USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM jsonb_array_elements(p_items) AS elem
         WHERE jsonb_typeof(elem) <> 'object'
            OR nullif(elem ->> 'product_id', '') IS NULL
            OR elem ->> 'quantity' IS NULL
            OR (elem ->> 'quantity')::integer <= 0
    ) THEN
        RAISE EXCEPTION 'invalid_order_item' USING ERRCODE = '22023';
    END IF;

    -- Serialize concurrent requests sharing the same idempotency key per tenant.
    IF v_idem_key IS NOT NULL THEN
        PERFORM pg_advisory_xact_lock(hashtext(p_tenant::text), hashtext(v_idem_key));

        SELECT id
          INTO v_order_id
          FROM orders
         WHERE tenant_id = p_tenant AND idempotency_key = v_idem_key;

        IF FOUND THEN
            RETURN v_order_id;
        END IF;
    END IF;

    IF p_actor IS NOT NULL AND nullif(current_setting('app.user_id', true), '') IS NULL THEN
        PERFORM set_config('app.user_id', p_actor::text, true);
    END IF;

    -- Collect distinct product IDs sorted ascending so FOR UPDATE avoids deadlocks.
    SELECT ARRAY(
        SELECT DISTINCT (elem ->> 'product_id')::uuid
          FROM jsonb_array_elements(p_items) AS elem
         ORDER BY 1
    ) INTO v_product_ids;

    PERFORM id
       FROM products
      WHERE id = ANY(v_product_ids)
        AND tenant_id = p_tenant
        AND deleted_at IS NULL
        AND is_active = true
      ORDER BY id
        FOR UPDATE;

    GET DIAGNOSTICS v_locked_cnt = ROW_COUNT;

    IF v_locked_cnt <> cardinality(v_product_ids) THEN
        RAISE EXCEPTION 'product_not_found_or_inactive' USING ERRCODE = 'TD002';
    END IF;

    IF nullif(p_customer_phone, '') IS NOT NULL THEN
        SELECT id
          INTO v_customer_id
          FROM customers
         WHERE tenant_id = p_tenant AND phone = p_customer_phone;
    END IF;

    -- Calculate totals strictly from DB prices and check offline negative stock.
    WITH req AS (
        SELECT (elem ->> 'product_id')::uuid AS product_id,
               sum((elem ->> 'quantity')::integer)::integer AS total_qty
          FROM jsonb_array_elements(p_items) AS elem
         GROUP BY 1
    )
    SELECT coalesce(sum(p.price_cents * req.total_qty::bigint), 0),
           v_offline AND bool_or(p.track_stock AND (p.stock_qty - req.total_qty) < 0)
      INTO v_subtotal, v_needs_review
      FROM req
      JOIN products p
        ON p.id = req.product_id AND p.tenant_id = p_tenant;

    v_number := fn_next_order_number(p_tenant);
    v_order_id := gen_random_uuid();

    INSERT INTO orders (
        id, tenant_id, number, channel, status,
        customer_id, customer_name, customer_phone,
        subtotal_cents, discount_cents, tax_cents, total_cents,
        notes, idempotency_key, needs_review, created_by, placed_at
    )
    VALUES (
        v_order_id, p_tenant, v_number, p_channel, 'pending',
        v_customer_id, nullif(p_customer_name, ''), nullif(p_customer_phone, ''),
        v_subtotal, 0, 0, v_subtotal,
        nullif(p_notes, ''), v_idem_key, coalesce(v_needs_review, false), p_actor, v_placed_at
    );

    INSERT INTO order_items (
        order_id, tenant_id, product_id, product_name,
        unit_price_cents, quantity, line_total_cents, notes
    )
    SELECT v_order_id,
           p_tenant,
           p.id,
           p.name,
           p.price_cents,
           (elem ->> 'quantity')::integer,
           p.price_cents * ((elem ->> 'quantity')::bigint),
           nullif(elem ->> 'notes', '')
      FROM jsonb_array_elements(p_items) AS elem
      JOIN products p
        ON p.id = (elem ->> 'product_id')::uuid AND p.tenant_id = p_tenant;

    -- Trigger trg_apply_inventory_movement updates stock_qty and raises TD001 if needed.
    INSERT INTO inventory_movements (
        tenant_id, product_id, qty_delta, reason, order_id, note, actor_user_id
    )
    SELECT p_tenant,
           oi.product_id,
           -oi.quantity,
           v_reason,
           v_order_id,
           'order #' || v_number::text,
           p_actor
      FROM order_items oi
     WHERE oi.order_id = v_order_id
     ORDER BY oi.product_id;

    RETURN v_order_id;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_status_timestamps ON orders;
DROP FUNCTION IF EXISTS fn_orders_status_timestamps();

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_channel_check;
ALTER TABLE orders ADD CONSTRAINT orders_channel_check
    CHECK (channel IN ('pos', 'web', 'whatsapp', 'voice', 'app'));

ALTER TABLE orders
    DROP COLUMN IF EXISTS cancelled_at,
    DROP COLUMN IF EXISTS completed_at,
    DROP COLUMN IF EXISTS ready_at,
    DROP COLUMN IF EXISTS preparing_at,
    DROP COLUMN IF EXISTS confirmed_at,
    DROP COLUMN IF EXISTS estimated_minutes,
    DROP COLUMN IF EXISTS payment_method,
    DROP COLUMN IF EXISTS delivery_fee_cents,
    DROP COLUMN IF EXISTS delivery_address,
    DROP COLUMN IF EXISTS fulfillment_type;

ALTER TABLE categories
    DROP COLUMN IF EXISTS description;

DROP INDEX IF EXISTS idx_tenants_listed_id_desc;
ALTER TABLE tenants
    DROP COLUMN IF EXISTS is_open,
    DROP COLUMN IF EXISTS is_listed;
