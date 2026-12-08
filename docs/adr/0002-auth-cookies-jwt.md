# ADR-0002: Sesión con cookies HttpOnly + JWT corto + refresh opaco
**Estado:** aceptada
**Contexto:** SPA/PWA con riesgo XSS; JWT en localStorage es robable.
**Decisión:** access JWT 15 min y refresh opaco rotativo (hash SHA-256 en DB, detección de reuso por familia) en cookies HttpOnly SameSite=Strict; CSRF double-submit + `Origin`.
**Consecuencias:** + XSS no roba tokens. − requiere mismo sitio (proxy `/api`) y manejo CSRF en el cliente. Clientes no-navegador (WhatsApp/voz) usan webhooks firmados, no sesiones.