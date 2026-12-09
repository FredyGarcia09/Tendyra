CREATE TABLE tenants (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug          citext NOT NULL UNIQUE CHECK (slug::text ~ '^[a-z0-9-]{3,40}$'),
    name          text NOT NULL,
    business_type text NOT NULL CHECK (business_type IN ('food','retail','apparel','services','other')),
    currency      char(3) NOT NULL DEFAULT 'MXN',
    timezone      text NOT NULL DEFAULT 'America/Mexico_City',
    settings      jsonb NOT NULL DEFAULT '{}',
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id     uuid NOT NULL REFERENCES tenants(id),
    email         citext NOT NULL UNIQUE,
    password_hash text NOT NULL,
    full_name     text NOT NULL,
    role          text NOT NULL CHECK (role IN ('owner','admin','manager','cashier')),
    is_active     boolean NOT NULL DEFAULT true,
    last_login_at timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE refresh_tokens (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    family_id   uuid NOT NULL,
    token_hash  bytea NOT NULL UNIQUE,
    expires_at  timestamptz NOT NULL,
    revoked_at  timestamptz,
    replaced_by uuid,
    user_agent  text,
    ip          inet,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE categories (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id  uuid NOT NULL REFERENCES tenants(id),
    name       text NOT NULL,
    slug       text NOT NULL,
    position   integer NOT NULL DEFAULT 0,
    is_active  boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, slug)
);

CREATE TABLE products (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id           uuid NOT NULL REFERENCES tenants(id),
    category_id         uuid REFERENCES categories(id) ON DELETE SET NULL,
    sku                 text,
    name                text NOT NULL,
    description         text,
    price_cents         bigint NOT NULL CHECK (price_cents >= 0),
    cost_cents          bigint CHECK (cost_cents >= 0),
    stock_qty           integer NOT NULL DEFAULT 0,
    track_stock         boolean NOT NULL DEFAULT true,
    low_stock_threshold integer NOT NULL DEFAULT 5,
    attributes          jsonb NOT NULL DEFAULT '{}',
    image_url           text,
    is_active           boolean NOT NULL DEFAULT true,
    deleted_at          timestamptz,
    search              tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
        setweight(to_tsvector('simple', coalesce(sku, '') || ' ' || coalesce(description, '')), 'B')
    ) STORED,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, sku)
);

CREATE TABLE customers (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id  uuid NOT NULL REFERENCES tenants(id),
    full_name  text NOT NULL,
    phone      text,
    email      citext,
    notes      text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, phone)
);

CREATE TABLE tenant_counters (
    tenant_id         uuid PRIMARY KEY REFERENCES tenants(id),
    last_order_number bigint NOT NULL DEFAULT 0
);

CREATE TABLE orders (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       uuid NOT NULL REFERENCES tenants(id),
    number          bigint NOT NULL,
    channel         text NOT NULL CHECK (channel IN ('pos','web','whatsapp','voice','app')),
    status          text NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','confirmed','preparing','ready','completed','cancelled')),
    customer_id     uuid REFERENCES customers(id) ON DELETE SET NULL,
    customer_name   text,
    customer_phone  text,
    subtotal_cents  bigint NOT NULL CHECK (subtotal_cents >= 0),
    discount_cents  bigint NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
    tax_cents       bigint NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
    total_cents     bigint NOT NULL CHECK (total_cents >= 0),
    notes           text,
    idempotency_key text,
    needs_review    boolean NOT NULL DEFAULT false,
    created_by      uuid,
    placed_at       timestamptz NOT NULL DEFAULT now(),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, number),
    UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE order_items (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id         uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    tenant_id        uuid NOT NULL REFERENCES tenants(id),
    product_id       uuid NOT NULL REFERENCES products(id),
    product_name     text NOT NULL,
    unit_price_cents bigint NOT NULL CHECK (unit_price_cents >= 0),
    quantity         integer NOT NULL CHECK (quantity > 0),
    line_total_cents bigint NOT NULL CHECK (line_total_cents >= 0),
    notes            text
);

CREATE TABLE inventory_movements (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id     uuid NOT NULL REFERENCES tenants(id),
    product_id    uuid NOT NULL REFERENCES products(id),
    qty_delta     integer NOT NULL CHECK (qty_delta <> 0),
    reason        text NOT NULL CHECK (reason IN
                  ('purchase','sale','sale_offline','adjustment','return','cancellation')),
    order_id      uuid REFERENCES orders(id) ON DELETE SET NULL,
    note          text,
    actor_user_id uuid,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id     uuid,
    table_name    text NOT NULL,
    record_id     uuid,
    action        text NOT NULL CHECK (action IN ('INSERT','UPDATE','DELETE')),
    actor_user_id uuid,
    old_data      jsonb,
    new_data      jsonb,
    changed_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai_conversations (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id    uuid NOT NULL REFERENCES tenants(id),
    channel      text NOT NULL,
    customer_id  uuid REFERENCES customers(id) ON DELETE SET NULL,
    external_ref text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai_messages (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id uuid NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
    tenant_id       uuid NOT NULL REFERENCES tenants(id),
    role            text NOT NULL CHECK (role IN ('user','assistant','system','tool')),
    content         text NOT NULL,
    tokens_in       integer,
    tokens_out      integer,
    created_at      timestamptz NOT NULL DEFAULT now()
);
