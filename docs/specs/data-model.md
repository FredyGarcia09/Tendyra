# Modelo de datos (PostgreSQL 17)

Estado: **v1 acordada** · Dueño: Database Engineer. Cambios = nueva migración + actualizar este doc.

Extensiones: `citext`, `pg_trgm`, `pgcrypto`. Convenciones: PK `uuid` (UUIDv7 generado en Rust; `gen_random_uuid()` como default), `created_at/updated_at timestamptz default now()` (salvo logs, movimientos e items), dinero en centavos `bigint`, enums = `text` + `CHECK`. Todas las tablas de negocio llevan `tenant_id`.

## Tablas
- **tenants**(id, slug citext UNIQUE CHECK `^[a-z0-9-]{3,40}$`, name, business_type CHECK food|retail|apparel|services|other, currency char(3)='MXN', timezone='America/Mexico_City', is_listed=true, is_open=true, settings jsonb='{}' — incluye perfil público tipado: `short_name`, `tagline`, `description`, `address`, `phone`, `hours`, `monogram`, `highlights[]`, `menu_lead`, `prep_base_minutes`, `prep_minutes_per_order`, `delivery_enabled`, `pickup_enabled`, `delivery_fee_cents`, `free_delivery_threshold_cents`)
- **users**(id, tenant_id, email citext UNIQUE global, password_hash, full_name, role CHECK owner|admin|manager|cashier, is_active=true, last_login_at)
- **refresh_tokens**(id, user_id→users CASCADE, family_id, token_hash bytea UNIQUE, expires_at, revoked_at, replaced_by, user_agent, ip inet, created_at) idx(user_id), idx(family_id)
- **categories**(id, tenant_id, name, slug, description, position=0, is_active=true, UNIQUE(tenant_id,slug))
- **products**(id, tenant_id, category_id→categories SET NULL, sku, name, description, price_cents ≥0, cost_cents, stock_qty=0, track_stock=true, low_stock_threshold=5, attributes jsonb='{}', image_url, is_active=true, deleted_at, **search tsvector GENERATED** (name peso A; sku+description peso B, config `simple`), UNIQUE(tenant_id,sku))
- **inventory_movements**(id, tenant_id, product_id, qty_delta ≠0, reason CHECK purchase|sale|sale_offline|adjustment|return|cancellation, order_id, note, actor_user_id, created_at)
- **customers**(id, tenant_id, full_name, phone, email citext, notes, UNIQUE(tenant_id,phone))
- **tenant_counters**(tenant_id PK, last_order_number)
- **orders**(id, tenant_id, number, channel CHECK pos|web|whatsapp|voice|app|concierge, status CHECK pending|confirmed|preparing|ready|completed|cancelled, fulfillment_type CHECK pickup|delivery, delivery_address, delivery_fee_cents=0, payment_method CHECK cash|card|transfer NULL, estimated_minutes=15, customer_id, customer_name, customer_phone, subtotal_cents, discount_cents=0, tax_cents=0, total_cents, notes, idempotency_key, needs_review=false, created_by, placed_at, confirmed_at, preparing_at, ready_at, completed_at, cancelled_at, UNIQUE(tenant_id,number), UNIQUE(tenant_id,idempotency_key))
- **order_items**(id, order_id→orders CASCADE, tenant_id, product_id, product_name *snapshot*, unit_price_cents, quantity >0, line_total_cents, notes)
- **audit_log**(id bigint identity, tenant_id, table_name, record_id, action, actor_user_id, old_data jsonb, new_data jsonb, changed_at)
- **ai_conversations**(id, tenant_id, channel, customer_id, external_ref) · **ai_messages**(id, conversation_id CASCADE, tenant_id, role CHECK user|assistant|system|tool, content, tokens_in, tokens_out, created_at)

## Índices
products: `(tenant_id,id DESC) WHERE deleted_at IS NULL`; `(tenant_id,updated_at,id)`; GIN(search); GIN(name gin_trgm_ops); `(tenant_id,category_id)`; parcial low-stock `(tenant_id) WHERE track_stock AND stock_qty<=low_stock_threshold`.
orders: `(tenant_id,status,created_at DESC)`; `(tenant_id,id DESC)`; `(tenant_id,created_at DESC,id DESC)`; `(tenant_id,status,created_at DESC,id DESC)`. movements: `(tenant_id,product_id,created_at DESC)`. audit: BRIN(changed_at) + `(tenant_id,table_name,record_id)`. ai_messages: `(conversation_id,created_at)`. Todas las FK indexadas.

## Triggers, funciones, procedimientos
- `fn_set_updated_at()` BEFORE UPDATE en tablas con `updated_at`.
- `fn_audit()` AFTER I/U/D en products, orders, users, categories. Actor = `nullif(current_setting('app.user_id',true),'')::uuid`. Excluye `password_hash` y `search` del jsonb.
- `trg_apply_inventory_movement` AFTER INSERT en movements: ajusta `products.stock_qty`; si `track_stock` y queda <0 y `reason<>'sale_offline'` ⇒ `RAISE EXCEPTION 'insufficient_stock' USING ERRCODE='TD001'`.
- `fn_next_order_number(tenant)` atómico (UPSERT … RETURNING).
- `fn_place_order(p_tenant, p_channel, p_items jsonb[{product_id,quantity,notes}], p_customer_name, p_customer_phone, p_notes, p_actor, p_idempotency_key, p_offline bool, p_placed_at, p_fulfillment_type='pickup', p_delivery_address=NULL, p_payment_method=NULL, p_initial_status='pending') → uuid`: idempotente por key; `FOR UPDATE` de productos ordenados por id; valida activos y del tenant; **precios y `delivery_fee_cents` desde DB**; calcula `estimated_minutes`; crea orden+items+movimientos (`sale`/`sale_offline`); `needs_review` si offline deja stock<0.
- `trg_orders_status_timestamps` BEFORE UPDATE en orders: registra `confirmed_at`, `preparing_at`, `ready_at`, `completed_at`, `cancelled_at`.
- `PROCEDURE sp_cancel_order(p_tenant, p_order, p_actor)`: valida estado, cancela, movimientos `cancellation` inversos.
- `fn_sales_summary(p_tenant,p_from,p_to)` y `fn_dashboard_metrics(p_tenant,p_from,p_to)` → métricas de ventas, `items_sold`, conteos por estado/stock, espera estimada, `series[]` y `top_products[]`. Vista `v_low_stock`.

## Migraciones
`backend/migration/sql/0001_extensions`, `0002_core_tables`, `0003_triggers_audit`, `0004_indexes`, `0005_order_functions`, `0006_orders_pagination_indexes`, `0007_sprint2_storefront_and_orders` (+ `.down.sql`). Inmutables una vez aplicadas.
