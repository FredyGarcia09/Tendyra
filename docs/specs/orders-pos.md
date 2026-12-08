# Spec: Órdenes y POS
Estado: Sprint 1 · Dueño: API (back), Staff Features (UI)

- `POST /orders` **requiere** `Idempotency-Key`; repetir devuelve la misma orden. Precios y totales los fija la DB (`fn_place_order`).
- Canales: pos, web, whatsapp, voice, app. Estados: pending→confirmed→preparing→ready→completed; `cancelled` vía `sp_cancel_order` (restituye stock).
- POS: grid desde Dexie (búsqueda + paginación local), carrito (Zustand), cobro ⇒ `outbox` + animación de ticket. **Funciona offline**; al reconectar se sincroniza.
- Órdenes offline: razón `sale_offline`, se aceptan con stock negativo y quedan `needs_review`.
- Órdenes UI: tabla con cursor prev/next, filtro por estado, cambio de estado, cancelar.
- Aceptación: doble POST misma key ⇒ misma orden; stock decrementa y se restaura al cancelar.