# Tendyra
PWA local-first para gestionar cualquier tienda: POS, inventario, catálogo y Concierge IA (chat, WhatsApp, voz).

## Arranque rápido
```powershell
Copy-Item .env.example .env
docker compose up -d db
docker compose up -d --build api
docker compose exec api api seed           # tenant demo: demo@tendyra.dev / SEED_OWNER_PASSWORD (en .env)
cd frontend; npm install; npm run dev      # http://localhost:5174
```

## Verificación
```powershell
.\scripts\check.ps1    # fmt, clippy -D warnings, cargo test, lint, typecheck, vitest, vite build + PWA
.\scripts\smoke.ps1    # prueba E2E contra http://localhost:8080/api/v1
```

Puertos: DB `55432`, API `8080`, web dev `5174`, web prod (`docker compose --profile prod up -d`) `8081`.
Demo tienda pública: `http://localhost:5174/s/demo` · Ver `AGENTS.md` para flujo de trabajo y `docs/` para specs.
