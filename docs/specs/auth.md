# Spec: Autenticación y autorización
Estado: Sprint 1 · Dueño: API Engineer (back), Platform Engineer (front)

## Requisitos (EARS)
- Cuando un usuario se registra, el sistema **creará** tenant + usuario `owner` e iniciará sesión.
- Cuando el login es válido, el sistema **emitirá** cookies `tendyra_at` (JWT 15 min, HttpOnly, Strict, Path=/), `tendyra_rt` (refresh opaco 256-bit, HttpOnly, Strict, Path=/api/v1/auth) y `tendyra_csrf` (legible por JS).
- Mientras la petición sea mutante y autenticada por cookie, el sistema **exigirá** `X-CSRF-Token` igual a la cookie y un `Origin` en `ALLOWED_ORIGINS`.
- Cuando se use un refresh ya rotado, el sistema **revocará toda la familia**.
- Si `JWT_SECRET` < 32 bytes, el servidor **no arrancará**.
- Contraseñas: argon2id, mínimo 10 caracteres. Login falla con mensaje genérico; 5 intentos/min por IP (429).
- Roles: owner|admin|manager|cashier. Escritura de productos/categorías/configuración de tienda: owner/admin/manager. Gestión de equipo (`/users`): owner/admin (solo owner crea/edita `admin`; prohibido editarse a sí mismo o a un `owner` desde `admin`). Reportes: financiero para owner/admin/manager; vista operativa sin montos para `cashier`. Órdenes: cualquier staff.
- Cuando un usuario se desactiva (`is_active=false`), el sistema **revocará** sus `refresh_tokens` y bloqueará login/refresh.
- `tenant_id` proviene solo de claims (`sub, tid, role, iat, exp, jti`).

## Aceptación
Sin CSRF ⇒ 403 · refresh reutilizado ⇒ 401 y familia revocada · cashier creando producto ⇒ 403 · usuario desactivado ⇒ 401 y tokens revocados · login masivo ⇒ 429 · `Secure` según `COOKIE_SECURE`.