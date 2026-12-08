# Spec: Local-first y sincronización
Estado: Sprint 1 · Dueño: Platform Engineer · ADR-0003

- Dexie: `products`, `categories`, `outbox{id,type,payload,idempotencyKey,status,attempts,createdAt}`, `meta{key,value}`.
- **Pull:** `GET /sync/products?since=<cursor>` por `(updated_at,id)`, incluye borrados lógicos; el cursor se guarda en `meta`.
- **Push:** el outbox procesa en orden FIFO; reintento con backoff exponencial; 4xx definitivo ⇒ `failed` visible al usuario; 5xx/red ⇒ reintento.
- Disparadores: evento `online`, foco de la app, intervalo 30 s; Background Sync solo como mejora progresiva.
- Servidor autoritativo en stock. Lo que requiere internet (IA, reportes, auth, catálogo público) muestra estado offline elegante (`OfflineBadge`).
- SW: precache del shell; NetworkFirst `GET /api/v1/public/**`; fuentes/imágenes CacheFirst; **nunca** `/api/v1/auth/**` ni datos autenticados; `navigateFallbackDenylist: [/^\/api/]`.
- Aceptación: sin red se puede cobrar; al volver, la orden aparece en el servidor una sola vez.