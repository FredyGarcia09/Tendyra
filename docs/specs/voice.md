# Spec: Pedidos por llamada (voz)
Estado: diseño, sin implementación en Sprint 1 · ADR-0005

- Opción recomendada: Twilio (SIP/Media Streams) ↔ proveedor de voz realtime (speech-to-speech) con las mismas herramientas del Concierge.
- Picos de demanda: llamadas concurrentes escalables, cola/overflow, transferencia a humano.
- Mismo flujo de pedido que WhatsApp (`fn_place_order`, estado `pending`, canal `voice`), transcripción en `ai_messages`.
- Riesgos: latencia, costo por minuto, consentimiento de grabación (legal), PII en transcripciones.