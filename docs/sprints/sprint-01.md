# Sprint 1 — Primer incremento vertical
**Objetivo:** un negocio demo puede registrarse, cargar productos, cobrar offline en el POS, recibir pedidos web y chatear con el Concierge, sobre una base segura y documentada.

| Historia | Dueño | Estado |
|---|---|---|
| Esquema DB, triggers, SP, índices | Database Engineer | ✅ |
| API: auth, productos, órdenes, sync, reportes | API Engineer | ✅ |
| API: catálogo público, IA, webhook WhatsApp | API Engineer | ✅ |
| Plataforma front: tema, UI kit, PWA, sync, landing, auth, dashboard | Frontend Platform | ✅ |
| POS, inventario, órdenes (UI) | Staff Features | ✅ |
| Catálogo público y Concierge (UI) | Customer Features | ✅ |
| Integración, smoke y revisión de seguridad | SM / Reviewer | ✅ |

## Review
- **Entregado en `develop`:** esquema PostgreSQL 17 (6 migraciones con triggers de stock/auditoría, `fn_place_order`, `sp_cancel_order`, `fn_sales_summary`, índices compuestos/GIN/trigram/BRIN), API Rust/Axum v1 (auth cookies HttpOnly + refresh rotativo + CSRF + rate limit proxy-aware, CRUD inventario, POS/órdenes idempotentes, sync delta, catálogo público, Concierge IA con `MockProvider`/`OpenAiCompatibleProvider`, webhook WhatsApp firmado), PWA React 19 + Tailwind v4 ("Noir Signal" oscuro, Dexie + outbox offline, landing, auth, dashboard, POS offline, inventario virtualizado, órdenes, catálogo `/s/:slug` y Concierge).
- **Verificado:** `scripts/check.ps1` verde (23 tests Rust + clippy `-D warnings` + fmt; lint + typecheck + 21 tests Vitest + build PWA `188.02 kB` gz) y `scripts/smoke.ps1` E2E completo verde contra PostgreSQL y API reales.

## Retro
- Compilar Rust en Docker con volumen nombrado `cargo-target` + `cargo-chef` mantuvo tiempos rápidos en Windows; además, `0006` resolvió un `Sort` en `list_orders` detectado por el revisor QA.
- La verificación escéptica y `smoke.ps1` atraparon a tiempo el `TrustedProxyIpKeyExtractor` (para rate limit detrás de proxy), la duplicación de cabeceras en `nginx.conf` y el orden de `Origin`/CSRF.
- Partir tareas grandes en fases (Fase A/B) con límite de 3 subagentes y salidas filtradas mantuvo estable el consumo de contexto y cuota.
