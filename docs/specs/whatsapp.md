# Spec: WhatsApp (Meta Cloud API)
Estado: Sprint 1 = webhook seguro; respuesta IA en Sprint 2

- `GET /webhooks/whatsapp`: verificación `hub.challenge` con `WHATSAPP_VERIFY_TOKEN` (403 si no coincide).
- `POST /webhooks/whatsapp`: validar `X-Hub-Signature-256` = HMAC-SHA256(body, `WHATSAPP_APP_SECRET`) en tiempo constante; inválida ⇒ 401; válida ⇒ log sin PII y 200.
- Tenant resuelto por `tenants.settings->>'whatsapp_phone_number_id'`.
- Sprint 2: mensaje entrante → Concierge → respuesta por Graph API; pedido en estado `pending` para confirmación humana.