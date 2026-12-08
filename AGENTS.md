# AGENTS.md â€” Tendyra

PWA local-first para gestionar cualquier tienda: POS, inventario, catÃ¡logo/pedidos de clientes y un **Concierge IA** (chat in-app, WhatsApp, voz).
Stack: React 19 + TS + Tailwind v4 (`frontend/`) Â· Rust + axum + SeaORM (`backend/`) Â· PostgreSQL 17. Todo en Docker salvo Node.

Rol humano: el usuario es Product Owner. El agente principal es **Scrum Master (SM)**; los subagentes son el **equipo**.
Docs y UI en espaÃ±ol (es-MX). CÃ³digo, identificadores y commits en inglÃ©s (Conventional Commits).

## Mapa (lee solo lo que tu tarea referencia)
| QuÃ© | DÃ³nde |
|---|---|
| VisiÃ³n y backlog | `docs/product/` |
| Sprint actual y estado | `docs/sprints/sprint-01.md` |
| Specs por feature (fuente de verdad) | `docs/specs/*.md`, contrato API `docs/specs/api/openapi.yaml` |
| Modelo de datos | `docs/specs/data-model.md` |
| Decisiones (ADR â‰¤ 1 pÃ¡g.) | `docs/adr/` |
| Sistema visual | `docs/design/design-system.md` |
| Reglas por capa | `backend/AGENTS.md`, `frontend/AGENTS.md` |

## Flujo SDD
1. **Spec** (requisitos EARS + criterios de aceptaciÃ³n) en `docs/specs/`.
2. **Tareas** = historias en `docs/sprints/sprint-XX.md` (el SM las asigna y actualiza la tabla de estado).
3. **Implementar** solo lo que la spec pide.
4. **Verificar** (ver DoD).
5. **Actualizar la spec/estado en el mismo cambio.** Si cÃ³digo y spec divergen, se arregla la spec o el cÃ³digo ese mismo dÃ­a; nunca se dejan desalineados.

**Anti-saturaciÃ³n:** actualiza docs existentes antes de crear nuevos; un spec por feature; ADR â‰¤ 1 pÃ¡gina; nada de docs de â€œpor si acasoâ€.

## Definition of Ready
Historia con spec, criterios de aceptaciÃ³n, dueÃ±o de archivos y comandos de verificaciÃ³n.

## Definition of Done
- `scripts/check.ps1` verde (fmt, clippy `-D warnings`, tests, lint, typecheck, build).
- Spec/estado actualizados. Sin secretos en repo. Checklist de seguridad abajo cumplido.
- Migraciones nuevas = archivo nuevo; **las aplicadas son inmutables**.

## No negociables de seguridad
- SQL **siempre parametrizado** (SeaORM o `Statement::from_sql_and_values`). Cero concatenaciÃ³n.
- Sin `dangerouslySetInnerHTML` ni `innerHTML`; texto de IA/usuario se renderiza como texto plano.
- `tenant_id` sale **solo de los claims**; todo repositorio filtra por tenant. Aislamiento verificable (otro tenant â‡’ 404).
- Precios y totales los calcula la **DB/servidor**, nunca el cliente.
- Auth: JWT corto + refresh opaco rotativo en cookies **HttpOnly SameSite=Strict**; CSRF double-submit + chequeo `Origin`. Nada de tokens en localStorage.
- Anti-clickjacking (`frame-ancestors 'none'`, `X-Frame-Options: DENY`), CSP estricta, `nosniff`, rate limiting en auth/chat/pÃºblico.
- Sin PII, contraseÃ±as ni tokens en logs. Errores al cliente en RFC 7807 sin detalles internos.
- Secretos solo en `.env` (ignorado). Nunca en prompts, cÃ³digo ni docs.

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
Shell = Windows PowerShell 5.1: sin `&&`; usa `curl.exe`; JSON vÃ­a archivo o `ConvertTo-Json`.

## Reglas de orquestaciÃ³n de agentes (costo, seguridad, rendimiento)
- **Brief** del SM incluye: rol, **archivos de su propiedad exclusiva**, docs a leer, criterios de aceptaciÃ³n, comandos de verificaciÃ³n, formato de reporte.
- MÃ¡x. **3 subagentes concurrentes**. Un subagente por Ã¡rea; reutilÃ­zalo (`send_message`) en vez de lanzar otro.
- Lee **solo** los docs referenciados; no explores todo el repo.
- No toques archivos de otro dueÃ±o: pide el cambio al SM.
- **Errores:** tras 1 intento fallido, busca con **`brave_web_search`** (una consulta a la vez: rate limit ~1/s) y cita la fuente en el reporte. **Nunca adivines** APIs, versiones o flags. No inventes dependencias; verifica con `npm view` / crates.io.
- Reporte final â‰¤ 200 palabras: archivos tocados, comandos ejecutados y su resultado, pendientes/riesgos.
- Decisiones de arquitectura (DB, auth, local-first) las toma el SM/PO, no se cambian en ejecuciÃ³n.
- EjecuciÃ³n destructiva (borrar volÃºmenes, `git reset --hard`, push) requiere orden explÃ­cita del usuario.
- Commits atÃ³micos, sin push.
