# AGENTS.md — Tendyra

PWA local-first para gestionar cualquier tienda: POS, inventario, catálogo/pedidos de clientes y un **Concierge IA** (chat in-app, WhatsApp, voz).
Stack: React 19 + TS + Tailwind v4 (`frontend/`) · Rust + axum + SeaORM (`backend/`) · PostgreSQL 17. Todo en Docker salvo Node.

Rol humano: el usuario es Product Owner. El agente principal es **Scrum Master (SM)**; los subagentes son el **equipo**.
Docs y UI en español (es-MX). Código, identificadores y commits en inglés (Conventional Commits).

## Mapa (lee solo lo que tu tarea referencia)
| Qué | Dónde |
|---|---|
| Visión y backlog | `docs/product/` |
| Sprint actual y estado | `docs/sprints/sprint-01.md` |
| Specs por feature (fuente de verdad) | `docs/specs/*.md`, contrato API `docs/specs/api/openapi.yaml` |
| Modelo de datos | `docs/specs/data-model.md` |
| Decisiones (ADR ≤ 1 pág.) | `docs/adr/` |
| Sistema visual | `docs/design/design-system.md` |
| Reglas por capa | `backend/AGENTS.md`, `frontend/AGENTS.md` |

## Flujo SDD
1. **Spec** (requisitos EARS + criterios de aceptación) en `docs/specs/`.
2. **Tareas** = historias en `docs/sprints/sprint-XX.md` (el SM las asigna y actualiza la tabla de estado).
3. **Implementar** solo lo que la spec pide.
4. **Verificar** (ver DoD).
5. **Actualizar la spec/estado en el mismo cambio.** Si código y spec divergen, se arregla la spec o el código ese mismo día; nunca se dejan desalineados.

**Anti-saturación:** actualiza docs existentes antes de crear nuevos; un spec por feature; ADR ≤ 1 página; nada de docs de “por si acaso”.

## Definition of Ready
Historia con spec, criterios de aceptación, dueño de archivos y comandos de verificación.

## Definition of Done
- `scripts/check.ps1` verde (fmt, clippy `-D warnings`, tests, lint, typecheck, build).
- Spec/estado actualizados. Sin secretos en repo. Checklist de seguridad abajo cumplido.
- Migraciones nuevas = archivo nuevo; **las aplicadas son inmutables**.

## No negociables de seguridad
- SQL **siempre parametrizado** (SeaORM o `Statement::from_sql_and_values`). Cero concatenación.
- Sin `dangerouslySetInnerHTML` ni `innerHTML`; texto de IA/usuario se renderiza como texto plano.
- `tenant_id` sale **solo de los claims**; todo repositorio filtra por tenant. Aislamiento verificable (otro tenant ⇒ 404).
- Precios y totales los calcula la **DB/servidor**, nunca el cliente.
- Auth: JWT corto + refresh opaco rotativo en cookies **HttpOnly SameSite=Strict**; CSRF double-submit + chequeo `Origin`. Nada de tokens en localStorage.
- Anti-clickjacking (`frame-ancestors 'none'`, `X-Frame-Options: DENY`), CSP estricta, `nosniff`, rate limiting en auth/chat/público.
- Sin PII, contraseñas ni tokens en logs. Errores al cliente en RFC 7807 sin detalles internos.
- Secretos solo en `.env` (ignorado). Nunca en prompts, código ni docs.

## Comandos
```powershell
Copy-Item .env.example .env            # primera vez
docker compose up -d db                # PostgreSQL (host: localhost:55432)
docker compose run --rm rust cargo <check|clippy|test|fmt>   # Rust vive en Docker
cd frontend; npm run <lint|typecheck|test|build|dev>
scripts/check.ps1                      # todos los checks
scripts/smoke.ps1                      # prueba E2E de la API
```
Puertos reasignados por `.env` (5432 y 5173 suelen estar ocupados): DB 55432, Vite 5174, API 8080.
Shell = Windows PowerShell 5.1: sin `&&`; usa `curl.exe`; JSON vía archivo o `ConvertTo-Json`.

## Reglas de orquestación de agentes (costo, seguridad, rendimiento)
- **Brief** del SM incluye: rol, **archivos de su propiedad exclusiva**, docs a leer, criterios de aceptación, comandos de verificación, formato de reporte.
- Máx. **3 subagentes concurrentes**, con el modelo que configuró el PO (heredado; no cambiarlo). Tareas grandes en fases. Un subagente por área; reutilízalo (`send_message`) en vez de lanzar otro.
- **Ahorro de tokens:** filtra salidas largas (`| Select-Object -Last 40`), no releas archivos, no hagas polling.
- Lee **solo** los docs referenciados; no explores todo el repo.
- No toques archivos de otro dueño: pide el cambio al SM.
- **Errores:** tras 1 intento fallido, busca con **`brave_web_search`** (una consulta a la vez: rate limit ~1/s) y cita la fuente en el reporte. **Nunca adivines** APIs, versiones o flags. No inventes dependencias; verifica con `npm view` / crates.io.
- Reporte final ≤ 200 palabras: archivos tocados, comandos ejecutados y su resultado, pendientes/riesgos.
- Decisiones de arquitectura (DB, auth, local-first) las toma el SM/PO, no se cambian en ejecución.
- Ejecución destructiva (borrar volúmenes, `git reset --hard`, push a `main`) requiere orden explícita del usuario.
- **Verificación del SM (cero confianza ciega):** todo reporte de subagente es una afirmación, no un hecho. Antes de integrar, el SM re-ejecuta los checks por su cuenta, revisa `git diff --stat` (sin archivos ajenos) y busca trampas (`#[ignore]`, `it.skip`, `.unwrap()` fuera de tests, `format!` en SQL, `execute_unprepared` fuera de `migration/`, `dangerouslySetInnerHTML`, `as any`, `@ts-ignore`, `eslint-disable`, `allow(clippy`).

## Qué sí / qué no (para cualquier agente)
- **Sí:** SDD (spec primero, código después, spec/sprint actualizados al cierre), commits atómicos en `feature/*` o `fix/*` → `develop` (`--no-ff`), pruebas reales antes de reportar.
- **No:** adivinar APIs/versiones, tocar archivos de otro dueño, saltar el checklist de seguridad, dejar tests vacíos/saltados, crear docs duplicados, o tocar `main` sin aprobación explícita del PO.

## Cómo retomar en una sesión nueva (Handoff)
1. Revisa `git branch --show-current` y `git status --short`: trabaja siempre en `develop` (o `feature/*` / `fix/*` desde `develop`).
2. Lee el sprint activo (`docs/sprints/sprint-XX.md`: `✅` hecho, `🔄` en curso, `⬜` pendiente) y `docs/product/backlog.md`.
3. Asegúrate de que **Docker Desktop** y `db` (`docker compose up -d db`) estén activos antes de compilar/probar Rust o PostgreSQL.
4. Si hay cambios sin commitear de una sesión interrumpida, verifícalos con `scripts/check.ps1` antes de continuar o integrarlos.

## Git
- `main` = estable; **nada se mergea ni se pushea a `main` sin aprobación explícita del PO**.
- `develop` = integración. `feature/<area>` y `fix/<tema>` salen de `develop` y vuelven con `merge --no-ff`.
- Los subagentes **no commitean** (comparten árbol); el SM commitea por área tras verificar. Push permitido solo a `develop` y `feature/*`/`fix/*`.
- Conventional Commits en inglés, atómicos. Prohibido force-push y reescribir historia publicada.
