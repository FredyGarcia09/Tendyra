-- Sprint 2: storefront listing/open status, category descriptions, order fulfillment/payment/timestamps,
-- updated fn_place_order with delivery fees & estimated wait, and fn_dashboard_metrics.

-- 1. Tenants: storefront visibility & open state
ALTER TABLE tenants
    ADD COLUMN is_listed boolean NOT NULL DEFAULT true,
    ADD COLUMN is_open   boolean NOT NULL DEFAULT true;

CREATE INDEX idx_tenants_listed_id_desc
    ON tenants (id DESC)
    WHERE is_listed = true;

-- 2. Categories: optional description
ALTER TABLE categories
    ADD COLUMN description text NULL;

-- 3. Orders: fulfillment, delivery fee, payment method, ETA, status timestamps, concierge channel
ALTER TABLE orders
    ADD COLUMN fulfillment_type   text NOT NULL DEFAULT 'pickup'
        CHECK (fulfillment_type IN ('pickup', 'delivery')),
    ADD COLUMN delivery_address   text NULL,
    ADD COLUMN delivery_fee_cents bigint NOT NULL DEFAULT 0
        CHECK (delivery_fee_cents >= 0),
    ADD COLUMN payment_method     text NULL
        CHECK (payment_method IS NULL OR payment_method IN ('cash', 'card', 'transfer')),
    ADD COLUMN estimated_minutes  integer NOT NULL DEFAULT 15
        CHECK (estimated_minutes >= 0),
    ADD COLUMN confirmed_at       timestamptz NULL,
    ADD COLUMN preparing_at       timestamptz NULL,
    ADD COLUMN ready_at           timestamptz NULL,
    ADD COLUMN completed_at       timestamptz NULL,
    ADD COLUMN cancelled_at       timestamptz NULL;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_channel_check;
ALTER TABLE orders ADD CONSTRAINT orders_channel_check
    CHECK (channel IN ('pos', 'web', 'whatsapp', 'voice', 'app', 'concierge'));

CREATE FUNCTION fn_orders_status_timestamps() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        CASE NEW.status
            WHEN 'confirmed' THEN
                NEW.confirmed_at := coalesce(NEW.confirmed_at, now());
            WHEN 'preparing' THEN
                NEW.preparing_at := coalesce(NEW.preparing_at, now());
            WHEN 'ready' THEN
                NEW.ready_at := coalesce(NEW.ready_at, now());
            WHEN 'completed' THEN
                NEW.completed_at := coalesce(NEW.completed_at, now());
            WHEN 'cancelled' THEN
                NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
            ELSE
                NULL;
        END CASE;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_orders_status_timestamps
    BEFORE UPDATE ON orders
    FOR EACH ROW
    EXECUTE FUNCTION fn_orders_status_timestamps();

-- 4. fn_place_order: extended with fulfillment, delivery fee calculation, payment method, ETA, initial status
DROP FUNCTION IF EXISTS fn_place_order(uuid, text, jsonb, text, text, text, uuid, text, boolean, timestamptz);

CREATE FUNCTION fn_place_order(
    p_tenant           uuid,
    p_channel          text,
    p_items            jsonb,
    p_customer_name    text DEFAULT NULL,
    p_customer_phone   text DEFAULT NULL,
    p_notes            text DEFAULT NULL,
    p_actor            uuid DEFAULT NULL,
    p_idempotency_key  text DEFAULT NULL,
    p_offline          boolean DEFAULT false,
    p_placed_at        timestamptz DEFAULT now(),
    p_fulfillment_type text DEFAULT 'pickup',
    p_delivery_address text DEFAULT NULL,
    p_payment_method   text DEFAULT NULL,
    p_initial_status   text DEFAULT 'pending'
) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE
    v_idem_key          text := nullif(p_idempotency_key, '');
    v_offline           boolean := coalesce(p_offline, false);
    v_placed_at         timestamptz := coalesce(p_placed_at, now());
    v_fulfillment_type  text := coalesce(nullif(p_fulfillment_type, ''), 'pickup');
    v_delivery_address  text := nullif(p_delivery_address, '');
    v_payment_method    text := nullif(p_payment_method, '');
    v_initial_status    text := coalesce(p_initial_status, 'pending');
    v_completed_at      timestamptz;
    v_order_id          uuid;
    v_number            bigint;
    v_customer_id       uuid;
    v_product_ids       uuid[];
    v_locked_cnt        integer;
    v_subtotal          bigint := 0;
    v_delivery_fee      bigint := 0;
    v_estimated_minutes integer := 15;
    v_needs_review      boolean := false;
    v_reason            text := CASE WHEN v_offline THEN 'sale_offline' ELSE 'sale' END;
    v_settings          jsonb := '{}'::jsonb;
    v_delivery_enabled  boolean := true;
    v_cfg_delivery_fee  bigint := 0;
    v_free_threshold    bigint;
    v_prep_base         integer := 15;
    v_prep_per_order    integer := 4;
    v_active_orders     integer := 0;
BEGIN
    IF v_initial_status NOT IN ('pending', 'completed') THEN
        RAISE EXCEPTION 'invalid_initial_status' USING ERRCODE = '22023';
    END IF;

    IF v_fulfillment_type NOT IN ('pickup', 'delivery') THEN
        RAISE EXCEPTION 'invalid_fulfillment_type' USING ERRCODE = '22023';
    END IF;

    IF v_payment_method IS NOT NULL AND v_payment_method NOT IN ('cash', 'card', 'transfer') THEN
        RAISE EXCEPTION 'invalid_payment_method' USING ERRCODE = '22023';
    END IF;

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

    SELECT coalesce(settings, '{}'::jsonb)
      INTO v_settings
      FROM tenants
     WHERE id = p_tenant;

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

    IF v_fulfillment_type = 'delivery' THEN
        v_delivery_enabled := coalesce(nullif(v_settings ->> 'delivery_enabled', '')::boolean, true);
        IF NOT v_delivery_enabled THEN
            RAISE EXCEPTION 'delivery_disabled' USING ERRCODE = '22023';
        END IF;

        v_cfg_delivery_fee := greatest(0, coalesce(nullif(v_settings ->> 'delivery_fee_cents', '')::bigint, 0));
        v_free_threshold := nullif(v_settings ->> 'free_delivery_threshold_cents', '')::bigint;

        IF v_free_threshold IS NOT NULL AND v_subtotal >= v_free_threshold THEN
            v_delivery_fee := 0;
        ELSE
            v_delivery_fee := v_cfg_delivery_fee;
        END IF;
    ELSE
        v_delivery_fee := 0;
    END IF;

    v_prep_base := coalesce(nullif(v_settings ->> 'prep_base_minutes', '')::integer, 15);
    v_prep_per_order := coalesce(nullif(v_settings ->> 'prep_minutes_per_order', '')::integer, 4);

    SELECT count(*)::integer
      INTO v_active_orders
      FROM orders
     WHERE tenant_id = p_tenant
       AND status IN ('pending', 'confirmed', 'preparing');

    v_estimated_minutes := greatest(1, v_prep_base + v_prep_per_order * v_active_orders);

    IF v_initial_status = 'completed' THEN
        v_completed_at := v_placed_at;
    ELSE
        v_completed_at := NULL;
    END IF;

    v_number := fn_next_order_number(p_tenant);
    v_order_id := gen_random_uuid();

    INSERT INTO orders (
        id, tenant_id, number, channel, status,
        fulfillment_type, delivery_address, delivery_fee_cents,
        payment_method, estimated_minutes,
        customer_id, customer_name, customer_phone,
        subtotal_cents, discount_cents, tax_cents, total_cents,
        notes, idempotency_key, needs_review, created_by, placed_at, completed_at
    )
    VALUES (
        v_order_id, p_tenant, v_number, p_channel, v_initial_status,
        v_fulfillment_type, v_delivery_address, v_delivery_fee,
        v_payment_method, v_estimated_minutes,
        v_customer_id, nullif(p_customer_name, ''), nullif(p_customer_phone, ''),
        v_subtotal, 0, 0, v_subtotal + v_delivery_fee,
        nullif(p_notes, ''), v_idem_key, coalesce(v_needs_review, false), p_actor, v_placed_at, v_completed_at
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

-- 5. Dashboard metrics over [p_from, p_to] + current stock & wait estimates
CREATE FUNCTION fn_dashboard_metrics(
    p_tenant uuid,
    p_from   timestamptz,
    p_to     timestamptz
) RETURNS TABLE (
    orders_count           bigint,
    revenue_cents          bigint,
    avg_ticket_cents       bigint,
    items_sold             bigint,
    pending_count          bigint,
    confirmed_count        bigint,
    preparing_count        bigint,
    ready_count            bigint,
    completed_count        bigint,
    cancelled_count        bigint,
    low_stock_count        bigint,
    out_of_stock_count     bigint,
    estimated_wait_minutes integer,
    series                 jsonb,
    top_products           jsonb
)
LANGUAGE sql STABLE AS $$
    WITH tenant_cfg AS (
        SELECT coalesce(
                   (SELECT timezone FROM tenants WHERE id = p_tenant),
                   'America/Mexico_City'
               ) AS tz,
               coalesce(
                   (SELECT settings FROM tenants WHERE id = p_tenant),
                   '{}'::jsonb
               ) AS settings
    ),
    ranged_orders AS (
        SELECT o.id,
               o.status,
               o.total_cents,
               o.placed_at
          FROM orders o
         WHERE o.tenant_id = p_tenant
           AND (p_from IS NULL OR o.placed_at >= p_from)
           AND (p_to IS NULL OR o.placed_at <= p_to)
    ),
    order_summary AS (
        SELECT count(*) FILTER (WHERE status <> 'cancelled')::bigint AS orders_count,
               coalesce(sum(total_cents) FILTER (WHERE status <> 'cancelled'), 0)::bigint AS revenue_cents,
               coalesce(round(avg(total_cents) FILTER (WHERE status <> 'cancelled')), 0)::bigint AS avg_ticket_cents,
               count(*) FILTER (WHERE status = 'pending')::bigint AS pending_count,
               count(*) FILTER (WHERE status = 'confirmed')::bigint AS confirmed_count,
               count(*) FILTER (WHERE status = 'preparing')::bigint AS preparing_count,
               count(*) FILTER (WHERE status = 'ready')::bigint AS ready_count,
               count(*) FILTER (WHERE status = 'completed')::bigint AS completed_count,
               count(*) FILTER (WHERE status = 'cancelled')::bigint AS cancelled_count
          FROM ranged_orders
    ),
    items_agg AS (
        SELECT coalesce(sum(oi.quantity), 0)::bigint AS items_sold
          FROM order_items oi
          JOIN ranged_orders ro ON ro.id = oi.order_id
         WHERE ro.status <> 'cancelled'
    ),
    stock_agg AS (
        SELECT count(*) FILTER (WHERE stock_qty <= low_stock_threshold)::bigint AS low_stock_count,
               count(*) FILTER (WHERE stock_qty <= 0)::bigint AS out_of_stock_count
          FROM products
         WHERE tenant_id = p_tenant
           AND deleted_at IS NULL
           AND is_active = true
           AND track_stock = true
    ),
    wait_calc AS (
        SELECT greatest(
                   1,
                   coalesce(nullif(tc.settings ->> 'prep_base_minutes', '')::integer, 15)
                   + coalesce(nullif(tc.settings ->> 'prep_minutes_per_order', '')::integer, 4)
                     * (
                         SELECT count(*)::integer
                           FROM orders o
                          WHERE o.tenant_id = p_tenant
                            AND o.status IN ('pending', 'confirmed', 'preparing')
                     )
               )::integer AS estimated_wait_minutes
          FROM tenant_cfg tc
    ),
    daily_buckets AS (
        SELECT to_char((ro.placed_at AT TIME ZONE tc.tz)::date, 'YYYY-MM-DD') AS bucket,
               count(*)::bigint AS orders_count,
               coalesce(sum(ro.total_cents) FILTER (WHERE ro.status <> 'cancelled'), 0)::bigint AS revenue_cents
          FROM ranged_orders ro
          CROSS JOIN tenant_cfg tc
         GROUP BY 1
         ORDER BY 1
    ),
    series_json AS (
        SELECT coalesce(
                   jsonb_agg(
                       jsonb_build_object(
                           'bucket', bucket,
                           'orders_count', orders_count,
                           'revenue_cents', revenue_cents
                       )
                       ORDER BY bucket
                   ),
                   '[]'::jsonb
               ) AS series
          FROM daily_buckets
    ),
    product_agg AS (
        SELECT oi.product_id,
               max(oi.product_name) AS product_name,
               sum(oi.quantity)::bigint AS qty_sold,
               sum(oi.line_total_cents)::bigint AS revenue_cents
          FROM order_items oi
          JOIN ranged_orders ro ON ro.id = oi.order_id
         WHERE ro.status <> 'cancelled'
         GROUP BY oi.product_id
         ORDER BY revenue_cents DESC, qty_sold DESC
         LIMIT 5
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
    SELECT os.orders_count,
           os.revenue_cents,
           os.avg_ticket_cents,
           ia.items_sold,
           os.pending_count,
           os.confirmed_count,
           os.preparing_count,
           os.ready_count,
           os.completed_count,
           os.cancelled_count,
           sa.low_stock_count,
           sa.out_of_stock_count,
           wc.estimated_wait_minutes,
           sj.series,
           tj.top_products
      FROM order_summary os
      CROSS JOIN items_agg ia
      CROSS JOIN stock_agg sa
      CROSS JOIN wait_calc wc
      CROSS JOIN series_json sj
      CROSS JOIN top_json tj;
$$;
