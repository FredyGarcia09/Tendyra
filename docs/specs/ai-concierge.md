# Spec: Concierge IA
Estado: Sprint 1 (base) · Dueño: API (back), Customer Features (UI) · ADR-0005

- Trait `LlmProvider`: `MockProvider` (default; responde con búsqueda real del catálogo del tenant) y `OpenAiCompatibleProvider` (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `/chat/completions`).
- Endpoints: `POST /ai/chat` (staff) y `POST /public/stores/{slug}/ai/chat` (rate limit 20/min). Se persiste en `ai_conversations`/`ai_messages`.
- Sprint 1 **sin** tool-calling ni streaming. La IA nunca ejecuta acciones privilegiadas; las respuestas se renderizan como texto plano.
- Prompt de sistema acotado al tenant; el contenido del usuario nunca se mezcla con instrucciones de sistema.
- Backlog: SSE, tools para crear pedidos `pending` vía `fn_place_order`, confirmación humana.