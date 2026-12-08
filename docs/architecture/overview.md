# Arquitectura

```mermaid
flowchart LR
  subgraph Cliente
    PWA["PWA React + Tailwind<br/>Service Worker + Dexie (outbox)"]
  end
  WA[WhatsApp Cloud API] -->|webhook firmado| API
  VOZ["Telefonía (futuro)"] -.-> API
  PWA -->|cookies HttpOnly + CSRF| API["API Rust (axum)"]
  API --> SEA[SeaORM / sqlx]
  SEA --> PG[("PostgreSQL 17<br/>triggers, SP, audit")]
  API --> LLM["LlmProvider<br/>Mock / OpenAI-compatible"]
```

Capas backend: handlers → service → repo (SeaORM). Reglas críticas (stock, órdenes) en la DB. Multi-tenant por `tenant_id` desde claims.
Local-first: ver `docs/specs/offline-sync.md`. Seguridad: ver `AGENTS.md`.