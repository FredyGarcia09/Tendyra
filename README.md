# Tendyra
PWA local-first para gestionar cualquier tienda: POS, inventario, catálogo y Concierge IA (chat, WhatsApp, voz).

## Arranque rápido
```powershell
Copy-Item .env.example .env
docker compose up -d db
docker compose up -d --build api
docker compose run --rm api seed          # tenant demo: demo@tendyra.dev / SEED_OWNER_PASSWORD
cd frontend; npm install; npm run dev     # http://localhost:5174
```
Puertos: DB 55432, API 8080, web 5174. Ver `AGENTS.md` para flujo de trabajo y `docs/` para specs.
