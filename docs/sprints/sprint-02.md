# Sprint 2 — Negocios reales, gestión de equipo y UX Noir Signal
**Objetivo:** reemplazar los datos mock de `frontend-demo` por flujos reales conectados a PostgreSQL y la API Rust: alta y configuración de negocios, directorio público vivo, gestión de empleados, órdenes con entrega/pago/timeline, consulta pública segura de pedidos, métricas operativas y mejoras visuales en todas las vistas.

| Historia | Dueño | Estado |
|---|---|---|
| Migración `0007`: perfil tienda, categorías, órdenes/timestamps, `fn_dashboard_metrics` | Database Engineer | ✅ |
| Plataforma UI + diseño (`Select`, `Textarea`, `StoreMark`, directorio vivo, `RegisterPage` corregida, Dashboard enriquecido, `/app/team`, `/app/settings`) | Frontend Platform | ✅ |
| API Rust: `/tenant`, `/users`, `PATCH/DELETE /categories`, filtro stock, órdenes/lookup, directorio público, métricas por rol y seed | API Engineer | ✅ |
| Staff UI: POS con método pago, Inventario KPIs/atributos/`±1`/categorías, Órdenes búsqueda/timeline | Staff Features | ✅ |
| Customer UI: Catálogo con perfil/entrega/`OrderLookupDialog` y Concierge 2 columnas con pulso en vivo | Customer Features | ✅ |
| Integración, `smoke.ps1` ampliado, `check.ps1` y revisión de seguridad Sprint 2 | SM / Reviewer | ✅ |

## Review
- **Entregado en `develop`:**
  - **PostgreSQL (`0007`):** `tenants.is_listed/is_open`, `categories.description`, `orders` con entrega/envío/método de pago/espera/canal `concierge`/timestamps automáticos (`trg_orders_status_timestamps`), `fn_place_order` calculando envío y espera en servidor, y `fn_dashboard_metrics`.
  - **API Rust/Axum:** `/tenant` (`GET|PATCH`), `/users` (`GET|POST|PATCH` con jerarquía de roles y revocación de `refresh_tokens` al desactivar o cambiar contraseña), `PATCH|DELETE /categories/{id}`, filtro `stock_state`, búsqueda/contadores de órdenes, directorio `GET /public/stores`, lookup público seguro `orders/lookup`, métricas redactadas para `cashier` y seed ampliado (`demo@tendyra.dev` + `cajero@tendyra.dev`).
  - **Frontend PWA:** diseño de `frontend-demo` integrado 100% contra API real (sin mocks): directorio vivo en landing, `RegisterPage` corregida, Dashboard operativo/gráficas, `/app/team`, `/app/settings`, POS con método de pago offline/online, Inventario con KPIs/atributos/`±1`/categorías, Órdenes con búsqueda/timeline, Catálogo enriquecido con `OrderLookupDialog` y Concierge de 2 columnas.
- **Verificado:** `scripts/smoke.ps1` E2E completo y `scripts/check.ps1` en verde (31 tests Rust + clippy `-D warnings` + fmt; ESLint + typecheck + 35 tests Vitest + build PWA `190.85 kB` gz) y auditoría Security & QA (0 críticos/altos).

## Retro
- Tener `frontend-demo` en una rama separada permitió aprovechar su UX/Noir Signal sin contaminar el frontend real ni introducir datos mock o cálculos en cliente.
- Ejecutar `smoke.ps1` en cada cambio de API detectó de inmediato diferencias de reglas de negocio (`completed` por defecto en POS vs cancelación) y validó permisos/redacción por rol.
- La auditoría QA de cierre protegió el checkout público contra fuga de PII en colisión de `Idempotency-Key` y alineó la revocación de sesiones al resetear contraseñas.
