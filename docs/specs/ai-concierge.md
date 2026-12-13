# Spec: Concierge IA
Estado: Sprint 2 · Dueño: API (back), Customer Features (UI) · ADR-0005

- Trait `LlmProvider`: `MockProvider` (default; responde con búsqueda real del catálogo y perfil de tienda; para staff incluye pulso operativo filtrado por rol) y `OpenAiCompatibleProvider` (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `/chat/completions`).
- Endpoints: `POST /ai/chat` (staff) y `POST /public/stores/{slug}/ai/chat` (rate limit 20/min). Se persiste en `ai_conversations`/`ai_messages`.
- Sin ejecución privilegiada ni fuga de datos financieros a `cashier`; las respuestas se renderizan siempre como texto plano.
- UI: widget flotante controlado (`?concierge=1`), sugerencias dinámicas y vista staff 2 columnas con pulso operativo en vivo.
- Backlog: SSE, tool-calling con confirmación humana, respuesta automática en WhatsApp.