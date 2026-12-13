# Spec: Catálogo e inventario
Estado: Sprint 2 · Dueño: API (back), Staff Features (inventario), Customer Features (catálogo público)

- El sistema **permitirá** CRUD completo de categorías (`GET|POST|PATCH|DELETE /categories`) y productos con `attributes` JSONB libre (`unit_label`, `ingredients`, `tags`, `specs`, `prep_minutes`, `featured`…), borrado lógico y SKU único por tenant.
- Listados con **paginación keyset**, filtro `?stock_state=low|out|ok` y búsqueda `q` (full-text `websearch_to_tsquery('simple')` + fallback trigram, parametrizado).
- Ajustes de stock solo vía `inventory_movements` (el trigger actualiza `stock_qty`; stock negativo ⇒ 409, salvo `sale_offline`).
- Directorio público (`GET /public/stores`) lista tiendas con `is_listed=true` paginadas; `/public/stores/{slug}/*` expone perfil público (`is_open`, horarios, entrega, espera estimada) y solo productos activos sin costos internos, rate limited.
- UI inventario: 4 KPIs, lista virtualizada infinita, filtro stock bajo/agotado, ajuste rápido `±1`, drawer crear/editar, gestión inline de categorías.
- Aceptación: crear→listar con `limit=2` y seguir `next_cursor` sin duplicados; otro tenant ⇒ 404.