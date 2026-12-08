# backend/AGENTS.md
Rust 2021 · axum 0.8 · SeaORM · PostgreSQL 17. Lee primero `docs/specs/data-model.md`, `docs/specs/api/openapi.yaml` y el spec del módulo.

## Estructura
`api/src/modules/<mod>/{handlers,service,repo,dto}.rs` — handlers delgados (extraer, validar, delegar); lógica en `service`; SQL/ORM solo en `repo`.
`api/src/entities/` entidades SeaORM a mano (la columna generada `products.search` NO va). `migration/sql/NNNN_*.sql` + `.down.sql`.

## Reglas
- Errores: tipo `AppError` → `application/problem+json` (RFC 7807). Errores de DB nunca llegan al cliente; `SQLSTATE TD001` ⇒ 409 `insufficient_stock`; violación unique ⇒ 409.
- Validación con `validator` en DTOs; límites: body 1 MB, timeout 30 s, `limit` ≤ 100.
- Paginación **keyset**: `{data, page:{next_cursor,has_more,limit}}`, cursor opaco base64url. Nunca OFFSET en listados grandes.
- Escrituras auditables dentro de transacción con `set_config('app.user_id', $1, true)` (`with_actor_txn`).
- Lógica crítica (órdenes, stock) vive en la DB (`fn_place_order`, `sp_cancel_order`, triggers); Rust solo la invoca con parámetros enlazados.
- IDs UUIDv7 generados en Rust. Dinero `i64` centavos. Enums como TEXT + CHECK.
- Auth: argon2id; JWT HS256 15 min (cookie `tendyra_at`); refresh opaco SHA-256 en DB con rotación y detección de reuso; CSRF `X-CSRF-Token` + `Origin`. `JWT_SECRET` < 32 bytes ⇒ no arranca.
- Rate limit con `tower_governor` (auth 5/min, chat público 20/min).
- Logs `tracing`; jamás PII/secretos. Config solo vía env (`config.rs`).
- Tests unitarios junto al código (`#[cfg(test)]`); sin `unwrap()` fuera de tests.

## Comandos (en Docker)
```powershell
docker compose run --rm rust cargo fmt --all -- --check
docker compose run --rm rust cargo clippy --all-targets -- -D warnings
docker compose run --rm rust cargo test
docker compose run --rm rust cargo run -p migration -- up   # down | status
```
`target/` y registry viven en volúmenes nombrados (rendimiento en Windows). La primera compilación tarda minutos: no hagas polling.
