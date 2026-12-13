# Spec: Órdenes y POS
Estado: Sprint 2 · Dueño: API (back), Staff Features (UI), Customer Features (lookup)

- `POST /orders` **requiere** `Idempotency-Key`; repetir devuelve la misma orden. Precios, `delivery_fee_cents` y `estimated_minutes` los fija la DB (`fn_place_order`).
- Canales: pos, web, whatsapp, voice, app, concierge. Estados: pending→confirmed→preparing→ready→completed (con timestamps automáticos por trigger); `cancelled` vía `sp_cancel_order` (restituye stock).
- Entrega y pago: `fulfillment_type` (`pickup|delivery`), `delivery_address`, `payment_method` (`cash|card|transfer`). Tienda con `is_open=false` rechaza pedidos públicos (409).
- POS: grid desde Dexie (búsqueda + paginación local), carrito (Zustand), selector de método de pago, cobro ⇒ `outbox` + ticket perforado. **Funciona offline**; al reconectar sincroniza.
- Órdenes offline: razón `sale_offline`, se aceptan con stock negativo y quedan `needs_review`.
- Órdenes UI: búsqueda `?q=`, contadores por estado, tabla con cursor prev/next, drawer con timeline real. Consulta pública (`GET /public/stores/{slug}/orders/lookup?number&phone`) exige número + ≥4 dígitos del teléfono.
- Aceptación: doble POST misma key ⇒ misma orden; delivery calcula envío en servidor; lookup falla si teléfono no coincide.