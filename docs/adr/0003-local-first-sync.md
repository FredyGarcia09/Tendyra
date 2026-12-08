# ADR-0003: Local-first con outbox idempotente
**Estado:** aceptada
**Decisión:** Dexie como fuente de lectura del POS; escrituras en `outbox` con `idempotencyKey`; pull delta por `(updated_at,id)`; servidor autoritativo (ventas offline aceptadas con `needs_review`).
**Alternativas descartadas:** CRDTs/replicación completa (complejidad innecesaria para el dominio; el stock es un contador con servidor autoritativo).
**Consecuencias:** + el POS nunca se detiene. − posibles ventas sin stock que requieren revisión.