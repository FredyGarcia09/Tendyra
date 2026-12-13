# Tendyra — Frontend Demo

Versión independiente y autocontenida del frontend de **Tendyra**, pensada para demostrar el producto completo sin backend: POS, inventario, pedidos multicanal, catálogo público y **Concierge IA**, con datos locales persistidos en el navegador.

> Todos los negocios, productos, precios, clientes y pedidos son datos de demostración. No hay llamadas a una API ni credenciales.

## Stack

- React 19 + TypeScript estricto
- Vite 8
- React Router 7
- Tailwind CSS v4 (tokens en CSS, sin `tailwind.config.js`)
- Motion
- Lucide
- Fuentes self-hosted: Instrument Serif, Hanken Grotesk y JetBrains Mono
- Identidad visual **Noir Signal** (negro, grafito y rojo señal)

## Inicio rápido

Requisitos: Node.js 22 o superior (probado con Node 24) y npm.

```bash
cd frontend-demo
npm install
npm run dev
```

La app queda en `http://localhost:5175`.

### Comandos

```bash
npm run dev        # servidor de desarrollo
npm run build      # typecheck + build de producción (dist/)
npm run preview    # sirve el build en http://localhost:5175
npm run typecheck  # TypeScript estricto
npm run lint       # ESLint sin warnings
```

## Recorrido de demostración

1. **Landing (`/`)**: conoce el producto y entra a cualquier tienda o panel con un clic.
2. **Catálogo (`/s/:slug`)**: navega el menú, agrega productos al carrito y envía un pedido. El pedido queda **pendiente de confirmación**.
3. **Concierge**: abre el botón flotante o la sección Concierge para preguntar por productos, precios, ingredientes, tiempos de entrega, el estado de un pedido o crear una orden nueva. También aparece en `/s/la-fogata?concierge=1` y en las demás tiendas.
4. **Acceso (`/acceso`)**: elige negocio y rol (Propietario, Encargado o Cajero). No hay formulario de login: es una demostración de acceso directo.
5. **Panel (`/panel/:slug`)**:
   - **Resumen**: métricas calculadas desde los pedidos aprobados, alerta de pedidos por aprobar, cocina en vivo y productos más vendidos.
   - **Caja POS**: cobra una venta de mostrador, descuenta existencias y genera un ticket.
   - **Inventario**: crea/edita productos, ajusta existencias y administra categorías.
   - **Órdenes**: revisa el detalle y presiona **Aprobar pedido**. El pedido pasa a preparación, se descuenta inventario y se actualizan los indicadores.
   - **Concierge**: consulta pedidos pendientes, ventas, existencias bajas y carga de cocina.
6. Vuelve al catálogo o al Concierge y pregunta por el pedido: el estado refleja la aprobación de la sucursal.

La barra flotante **Negocios** (landing, acceso y catálogo) permite cambiar de tienda, abrir su panel y cambiar de rol. Dentro del panel, el botón **Cambiar negocio** abre el mismo selector; el rol se cambia desde el menú lateral o el encabezado móvil.

## Negocios incluidos

| Negocio | Slug | Giro |
|---|---|---|
| Pizzería La Fogata | `la-fogata` | Pizzería de horno de leña |
| Taquería La Brasa | `taqueria-la-brasa` | Taquería al carbón |
| Café Bruma | `cafe-bruma` | Cafetería de especialidad |
| Atelier Nube | `atelier-nube` | Boutique de edición limitada |

**Pizzería La Fogata** es el negocio principal: incluye pizzas clásicas y de especialidad, entradas, complementos, bebidas, postres, existencias, tiempos de cocina y pedidos iniciales pendientes, en preparación y entregados. Los demás negocios tienen catálogos, atributos y métricas propias para demostrar el aislamiento multi-negocio.

## Persistencia y restablecimiento

- El estado se guarda en `localStorage` con la clave `tendyra-demo-v1`.
- Se conservan catálogos, productos, existencias, pedidos, carritos, conversaciones y el rol/negocio activo.
- Para volver a los datos iniciales: abre **Negocios** (o **Cambiar negocio** dentro del panel) → **Restablecer datos iniciales** y confirma. También se puede limpiar el almacenamiento del sitio desde el navegador.
- Los pedidos, carritos y conversaciones son independientes por negocio.

## Rutas

| Ruta | Vista |
|---|---|
| `/` | Landing editorial |
| `/acceso` | Selección de negocio y rol |
| `/s/:slug` | Catálogo público y carrito |
| `/panel/:slug` | Resumen operativo |
| `/panel/:slug/caja` | Punto de venta |
| `/panel/:slug/inventario` | Inventario y categorías |
| `/panel/:slug/ordenes` | Pedidos, aprobación y seguimiento |
| `/panel/:slug/concierge` | Concierge operativo del equipo |

Las rutas inexistentes muestran una vista amable en español; un catálogo con slug desconocido muestra “No encontramos esta tienda”.

## Despliegue en Vercel

El proyecto incluye `vercel.json` con un *rewrite* de SPA para que las rutas directas como `/s/la-fogata` o `/panel/la-fogata/ordenes` no devuelvan 404 al recargar:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

Pasos recomendados:

1. Importa el repositorio en Vercel.
2. Configura **Root Directory** en `frontend-demo`.
3. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
4. Despliega. No se necesitan variables de entorno ni backend.

La configuración de rewrite sigue la documentación oficial de Vercel para SPAs con Vite: <https://vercel.com/docs/frameworks/frontend/vite#using-vite-to-make-spas>.

## Estructura

```
src/
  app/          rutas, layout y carga de la app
  data/         tipos, datos iniciales y motor de estado local
  design/       tokens Noir Signal y componentes UI
  features/
    landing/    landing editorial
    access/     selección de negocio y rol
    catalog/    catálogo público, carrito y seguimiento
    panel/      resumen, POS, inventario, órdenes y Concierge operativo
    concierge/  widget, chat y motor de respuestas en español
    shared/     cambio de negocio, marcas y estados
  lib/          dinero, fechas, métricas y cálculos de pedidos
```

## Notas de producto

- Precios y totales se calculan a partir del catálogo y los pedidos del negocio activo; el Concierge no inventa cifras.
- Los pedidos del catálogo y del Concierge nacen en estado **pendiente**; la sucursal los aprueba manualmente.
- Aprobar descuenta inventario; cancelar una orden aprobada lo restituye.
- El panel de Caja POS descuenta inventario inmediatamente porque representa una venta cobrada en mostrador.
- Los textos de usuario y del Concierge se renderizan como texto plano.
