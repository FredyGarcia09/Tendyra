-- Atomic per-tenant sequential order number generator.
CREATE FUNCTION fn_next_order_number(p_tenant uuid) RETURNS bigint
LANGUAGE sql AS $$
    INSERT INTO tenant_counters (tenant_id, last_order_number)
    VALUES (p_tenant, 1)
    ON CONFLICT (tenant_id) DO UPDATE
        SET last_order_number = tenant_counters.last_order_number + 1
    RETURNING last_order_number;
$$;

-- Place an order idempotently using DB prices, deterministic row locking, and inventory movements.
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

-- Cancel an open order and insert inverse cancellation movements to restore stock.
CREATE PROCEDURE sp_cancel_order(
    p_tenant uuid,
    p_order  uuid,
    p_actor  uuid DEFAULT NULL
)
LANGUAGE plpgsql AS $$
DECLARE
    v_status text;
BEGIN
    SELECT status
      INTO v_status
      FROM orders
     WHERE id = p_order AND tenant_id = p_tenant
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'order_not_found' USING ERRCODE = 'TD002';
    END IF;

    IF v_status NOT IN ('pending', 'confirmed', 'preparing', 'ready') THEN
        RAISE EXCEPTION 'order_cannot_be_cancelled' USING ERRCODE = 'TD003';
    END IF;

    IF p_actor IS NOT NULL AND nullif(current_setting('app.user_id', true), '') IS NULL THEN
        PERFORM set_config('app.user_id', p_actor::text, true);
    END IF;

    UPDATE orders
       SET status = 'cancelled'
     WHERE id = p_order AND tenant_id = p_tenant;

    PERFORM id
       FROM products
      WHERE tenant_id = p_tenant
        AND id IN (
            SELECT DISTINCT product_id
              FROM inventory_movements
             WHERE order_id = p_order
               AND tenant_id = p_tenant
               AND reason IN ('sale', 'sale_offline')
        )
      ORDER BY id
        FOR UPDATE;

    INSERT INTO inventory_movements (
        tenant_id, product_id, qty_delta, reason, order_id, note, actor_user_id
    )
    SELECT tenant_id,
           product_id,
           -qty_delta,
           'cancellation',
           order_id,
           'order cancelled',
           p_actor
      FROM inventory_movements
     WHERE order_id = p_order
       AND tenant_id = p_tenant
       AND reason IN ('sale', 'sale_offline')
     ORDER BY product_id;
END;
$$;

-- Sales summary over non-cancelled orders in [p_from, p_to] plus top 10 products.
CREATE FUNCTION fn_sales_summary(
    p_tenant uuid,
    p_from   timestamptz,
    p_to     timestamptz
) RETURNS TABLE (
    orders_count     bigint,
    revenue_cents    bigint,
    avg_ticket_cents bigint,
    top_products     jsonb
)
LANGUAGE sql STABLE AS $$
    WITH filtered_orders AS (
        SELECT id, total_cents
          FROM orders
         WHERE tenant_id = p_tenant
           AND status <> 'cancelled'
           AND (p_from IS NULL OR placed_at >= p_from)
           AND (p_to IS NULL OR placed_at <= p_to)
    ),
    summary AS (
        SELECT count(*)::bigint AS orders_count,
               coalesce(sum(total_cents), 0)::bigint AS revenue_cents,
               coalesce(round(avg(total_cents)), 0)::bigint AS avg_ticket_cents
          FROM filtered_orders
    ),
    product_agg AS (
        SELECT oi.product_id,
               max(oi.product_name) AS product_name,
               sum(oi.quantity)::bigint AS qty_sold,
               sum(oi.line_total_cents)::bigint AS revenue_cents
          FROM order_items oi
          JOIN filtered_orders fo ON fo.id = oi.order_id
         GROUP BY oi.product_id
         ORDER BY revenue_cents DESC, qty_sold DESC
         LIMIT 10
    ),
    top_json AS (
        SELECT coalesce(
            jsonb_agg(
                jsonb_build_object(
                    'product_id', product_id,
                    'product_name', product_name,
                    'qty_sold', qty_sold,
                    'revenue_cents', revenue_cents
                )
                ORDER BY revenue_cents DESC, qty_sold DESC
            ),
            '[]'::jsonb
        ) AS top_products
          FROM product_agg
    )
    SELECT s.orders_count,
           s.revenue_cents,
           s.avg_ticket_cents,
           t.top_products
      FROM summary s
      CROSS JOIN top_json t;
$$;

-- Active, non-deleted tracked products at or below their low-stock threshold.
CREATE VIEW v_low_stock AS
SELECT id,
       tenant_id,
       category_id,
       sku,
       name,
       stock_qty,
       low_stock_threshold,
       (low_stock_threshold - stock_qty) AS deficit_qty
  FROM products
 WHERE track_stock = true
   AND stock_qty <= low_stock_threshold
   AND deleted_at IS NULL
   AND is_active = true;
