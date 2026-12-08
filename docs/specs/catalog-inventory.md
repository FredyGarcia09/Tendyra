# Spec: Catálogo e inventario
Estado: Sprint 1 · Dueño: API (back), Staff Features (inventario), Customer Features (catálogo público)

- El sistema **permitirá** CRUD de categorías y productos con `attributes` JSONB libre (talla, color, extras…), borrado lógico y SKU único por tenant.
- Listados con **paginación keyset** y búsqueda `q` (full-text `websearch_to_tsquery('simple')` + fallback trigram, parametrizado).
- Ajustes de stock solo vía `inventory_movements` (el trigger actualiza `stock_qty`; stock negativo ⇒ 409, salvo `sale_offline`).
- Catálogo público (`/public/stores/{slug}/*`): solo productos activos, sin costos ni stock exacto sensible, rate limited.
- UI inventario: lista virtualizada infinita, drawer crear/editar, alerta low-stock, ajuste de stock.
- Aceptación: crear→listar con `limit=2` y seguir `next_cursor` sin duplicados; otro tenant ⇒ 404.