# Tendyra
PWA local-first para gestionar cualquier tienda: POS, inventario, catálogo y Concierge IA (chat, WhatsApp, voz).

## Arranque rápido
```powershell
Copy-Item .env.example .env
docker compose up -d db
docker compose up -d --build api
docker compose exec api api seed           # siembra tienda "demo" + owner + cajero
cd frontend; npm install; npm run dev      # http://localhost:5174
```

## Cómo probar flujos principales
- **Alta de negocio nuevo:** `http://localhost:5174/register` (crea tienda + propietario) · configuración en `/app/settings`.
- **Gestión de empleados:** `/app/team` (alta, roles `admin|manager|cashier`, activar/desactivar, cambio de contraseña).
- **Credenciales demo** (contraseña `SEED_OWNER_PASSWORD` en `.env`, por defecto `Demo-Pass-2026!`):
  - Propietario: `demo@tendyra.dev`
  - Cajero (vista operativa sin finanzas): `cajero@tendyra.dev`
- **Catálogo público y consulta de pedidos:** `http://localhost:5174/s/demo` (y directorio vivo en `/`).

## Verificación
```powershell
.\scripts\check.ps1    # fmt, clippy -D warnings, cargo test, lint, typecheck, vitest, vite build + PWA
.\scripts\smoke.ps1    # prueba E2E contra http://localhost:8080/api/v1
```

Puertos: DB `55432`, API `8080`, web dev `5174`, web prod (`docker compose --profile prod up -d`) `8081`.
Ver [AGENTS.md](AGENTS.md) para flujo de trabajo y `docs/` para specs.
