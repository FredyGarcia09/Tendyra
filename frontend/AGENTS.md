# frontend/AGENTS.md
React 19 · TypeScript strict · Tailwind v4 · Vite · PWA. Lee `docs/design/design-system.md` y el spec de tu feature.

## Estructura
`src/app` router/providers · `src/design` tokens y `components/ui` · `src/lib` (api, db, sync, money) · `src/pwa` · `src/features/<x>`.
Rutas con `React.lazy`. Presupuesto JS inicial < 200 KB gz.

## Reglas
- Tailwind v4: tokens en CSS (`@theme`), sin `tailwind.config.js`. Solo tokens semánticos (`bg-surface`, `text-fg`, `accent`); nunca hex sueltos en componentes.
- Solo modo oscuro activo; tokens `light` preparados (`[data-theme=light]`), sin toggle aún.
- Animación: solo `transform`/`opacity`, librería `motion`, respeta `prefers-reduced-motion`.
- Seguridad: prohibido `dangerouslySetInnerHTML`/`innerHTML` (regla ESLint). Sin tokens en localStorage. Fetch con `credentials: 'include'`, header `X-CSRF-Token` leído de la cookie `tendyra_csrf`, refresh-on-401 single-flight.
- Server state = TanStack Query; UI/carrito = Zustand; formularios = react-hook-form + zod.
- **Local-first:** lecturas del POS salen de Dexie; escrituras a `outbox` con `idempotencyKey` UUID; sync en `online`, foco e intervalo 30 s. El Service Worker **nunca** cachea `/api/v1/auth/**` ni respuestas autenticadas.
- Paginación: infinita con `useInfiniteQuery`+`@tanstack/react-virtual` (inventario); prev/next con pila de cursores (órdenes); local sobre Dexie (POS).
- Dinero en centavos; `Intl` es-MX. Accesibilidad: contraste AA, foco visible, objetivos táctiles ≥ 44px, mobile-first.
- Textos de IA/usuario siempre como texto plano.
- Versiones pinneadas; verifica con `npm view`. No agregues dependencias sin necesidad.

## Comandos
`npm run dev` (puerto 5174, proxy `/api` → :8080) · `lint` · `typecheck` · `test -- --run` · `build` (genera `sw.js` y manifest). El SW solo se valida con `build` + `preview`.
