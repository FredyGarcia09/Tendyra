# ADR-0001: PostgreSQL 17 como base de datos
**Estado:** aceptada
**Contexto:** necesitamos triggers, logs/auditoría, índices avanzados, SP, esquema flexible para cualquier giro y crecimiento multi-tenant.
**Decisión:** PostgreSQL 17 (vs MySQL/MariaDB). PL/pgSQL maduro (funciones, PROCEDURES, triggers), JSONB para atributos por giro, GIN/trigram/BRIN/índices parciales, full-text integrado, `timestamptz`, constraints CHECK reales y RLS disponible a futuro.
**Consecuencias:** + capacidades avanzadas, ecosistema Rust (sqlx/SeaORM) sólido. − más ajuste operativo que MySQL; el equipo debe dominar PL/pgSQL. Enums como TEXT+CHECK para evolucionar sin fricción.