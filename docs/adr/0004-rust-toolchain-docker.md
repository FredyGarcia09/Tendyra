# ADR-0004: Toolchain Rust en Docker
**Estado:** aceptada
**Contexto:** el host Windows no tiene Rust ni MSVC Build Tools.
**Decisión:** compilar/probar con `docker compose run --rm rust …`; `target/` y registry en volúmenes nombrados (el bind mount de Windows es lentísimo). Imagen de producción multi-stage con cargo-chef, usuario no-root.
**Consecuencias:** + entorno reproducible, sin instalar nada. − primera compilación lenta; el IDE local no tiene rust-analyzer sin configuración extra.