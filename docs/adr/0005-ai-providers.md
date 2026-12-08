# ADR-0005: IA detrás de un trait y voz diferida
**Estado:** aceptada
**Decisión:** `LlmProvider` con `MockProvider` por defecto (cero costo/cero claves) y proveedor OpenAI-compatible configurable por env. La IA nunca ejecuta acciones privilegiadas y el texto se renderiza plano. Voz: Twilio + proveedor realtime, diferida a Sprint 3 (ver `docs/specs/voice.md`).
**Consecuencias:** + sin lock-in y sin gasto en desarrollo. − el Mock no refleja la calidad real; probar con proveedor real antes de producción.