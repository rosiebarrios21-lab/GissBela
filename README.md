# GissBela · Administración de productos

Panel web para cargar **productos** y **marcas**. Es una aplicación 100% frontend
(React) que usa **Supabase** como backend: base de datos, autenticación y
almacenamiento de fotos.

- Solo entran los usuarios habilitados como **administradores**. No hay registro público.
- Precios en **guaraníes** (enteros, sin decimales): compra, minorista y mayorista.
- Cada producto tiene nombre, descripción, marca, los tres precios, stock y una foto opcional.

## Requisitos

- Node.js 20 o superior
- El archivo `.env` en la raíz (ver `.env.example`)

| Variable | Para qué | ¿Llega al navegador? |
|---|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto | Sí |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave pública | Sí |
| `SUPABASE_SECRET_KEY` | Scripts de administración | **No** |
| `SUPABASE_BD` | Migraciones (conexión directa a Postgres) | **No** |

> Vite solo expone las variables que empiezan con `VITE_`. Nunca le agregues
> ese prefijo a la clave secreta ni a la conexión de la base. El `.env` está en
> `.gitignore` y no se sube al repositorio.

## Uso

```powershell
npm install
npm run dev            # abre http://localhost:5173
```

### Crear un administrador

```powershell
npm run crear-admin
```

Pide email y contraseña (la contraseña no se muestra al escribirla). Si el email
ya existe, lo habilita como administrador y ofrece cambiarle la contraseña.

### Otros comandos

| Comando | Qué hace |
|---|---|
| `npm run build` | Compila para producción en `dist/` |
| `npm run lint` | Revisa el código |
| `npm run db:push -- --dry-run` | Muestra las migraciones pendientes sin aplicarlas |
| `npm run db:push -- --yes` | Aplica las migraciones pendientes en Supabase |
| `npm run db:types` | Regenera `src/lib/database.types.ts` desde la base |
| `npm run probar-seguridad` | Prueba las reglas de acceso con usuarios temporales y borra todo al terminar |

## Cambios en la base de datos

1. Crear una migración nueva: `npx supabase migration new <nombre>`
2. Escribir el SQL en el archivo creado en `supabase/migrations/`
3. `npm run db:push -- --dry-run` y después `npm run db:push -- --yes`
4. `npm run db:types` para actualizar los tipos
5. `npm run probar-seguridad` si tocaste permisos

## Seguridad

- **RLS** activado en todas las tablas: solo quien figura en `administradores`
  puede leer o modificar marcas y productos. Un usuario logueado que no es admin
  ve la pantalla "Tu cuenta no tiene acceso".
- `administradores` no se puede modificar desde el navegador: solo con la clave
  secreta (`npm run crear-admin`).
- Las fotos están en el bucket público `productos` (JPG/PNG/WebP, **300 KB como máximo**):
  cualquiera con el enlace puede verlas, pero solo los admins pueden subir o borrar.
  Se aceptan fotos de hasta **4 MB**: el navegador las achica a 1200 px, las convierte a
  WebP y baja la calidad (y si hace falta el tamaño) hasta que pesen 300 KB o menos
  (`src/features/productos/optimizarFoto.ts`). También se descartan los datos EXIF.
- No se puede borrar una marca que tenga productos.

## Estructura

```
src/
  auth/            sesión (AuthProvider) y rutas protegidas
  components/      layout, diálogo de confirmación y componentes de shadcn/ui (ui/)
  features/
    marcas/        consultas y formulario de marcas
    productos/     consultas, formulario, carga de fotos y campos numéricos
  lib/             cliente de Supabase, tipos generados y formatos (₲)
  pages/           Login, Productos, Marcas
scripts/           crear-admin, db:push/db:types, prueba de seguridad
supabase/
  migrations/      esquema de la base (tablas, RLS, bucket)
```

## Tecnologías

React 19 · TypeScript · Vite · Tailwind CSS v4 · shadcn/ui · React Router ·
TanStack Query · React Hook Form + Zod · Supabase (Postgres, Auth, Storage).

Los *skills* de Supabase y shadcn para Claude Code están en `.claude/skills/`
(se actualizan con `npx skills update`).

## App instalable (PWA)

- Se instala desde el navegador del celular ("Agregar a la pantalla de inicio") o desde la barra de direcciones en la computadora.
- El service worker solo funciona en la versión compilada: `npm run build && npx vite preview`. En `npm run dev` no se registra.
- Guarda la app (pantallas, estilos, fuentes) y las fotos de productos para que abra rápido y sin conexión. Los datos y la sesión **no** se guardan: siempre se piden a Supabase.
- Cuando se publica una versión nueva, la app muestra un aviso con el botón "Actualizar".
- Íconos en `public/`: `pwa-192x192.png`, `pwa-512x512.png`, `maskable-icon-512x512.png` (Android) y `apple-touch-icon.png` (iPhone). Se generaron a partir de `logo-labios.png`.
- Para instalarla en un celular hace falta servirla por **HTTPS** (o `localhost`). Con la app solo local, eso queda para cuando se publique.

## Ventas y clientes

- **Nueva venta** (`/ventas/nueva`): entrega (retira en el local o envío con costo adicional y dirección), cliente con o sin nombre (se puede elegir uno guardado o escribir nombre y RUC/CI y, opcionalmente, guardarlo), precios minorista o mayorista (cada precio se puede modificar), descuento sobre el total, método de pago y notas. El borrador se guarda en el dispositivo hasta finalizar.
- Al **finalizar**, la función `registrar_venta` (en la base, en una sola transacción) recalcula los totales, guarda una copia de los datos del cliente y de cada producto, y **descuenta el stock**. Si no alcanza, la venta se registra igual y el stock queda en 0.
- **Anular** una venta (`anular_venta`) devuelve al stock exactamente lo que se había descontado.
- Las ventas no se pueden crear, editar ni borrar directamente desde la API: solo con esas dos funciones (ambas exigen ser administrador).
- **Comprobante**: se genera en el navegador como **PDF** (A5, con varias páginas si hace falta) o **imagen PNG**. En el celular se abre el menú de compartir (WhatsApp, etc.); en la computadora se descarga. Es un comprobante interno, **no es factura legal**.
- Los datos del negocio que salen en el comprobante (teléfono, Instagram, dirección, mensaje final) se editan en `src/features/ventas/negocio.ts`.
- `npm run probar-ventas` corre 68 pruebas de seguridad y lógica con datos propios que después borra. Ojo: cada corrida usa números de comprobante, así que después de tener ventas reales va a dejar saltos en la numeración.

## Catálogo público

- `/catalogo` es una página **pública** (no pide inicio de sesión) para compartir con clientes: foto, marca, nombre, descripción breve y precios minorista y mayorista. Tiene búsqueda, filtro por marca, orden y detalle de cada producto (`/catalogo?p=<id>`, enlace directo a un producto).
- En el panel, la sección **Catálogo** (`/ver-catalogo`) muestra el catálogo tal como lo ven los clientes, con botones para compartir, copiar o abrir el enlace.
- Seguridad: el visitante anónimo solo puede leer, por permisos de columna, `id, nombre, descripcion, marca_id, foto_path, precio_minorista, precio_mayorista` de productos y `id, nombre` de marcas. Precio de compra, stock, márgenes, clientes y ventas siguen bloqueados (lo verifica `npm run probar-seguridad`).
- **Catálogo → Editar catálogo** (en el panel):
  - *Datos del negocio*: WhatsApp (activa el botón **Consultar** y el botón flotante), Instagram, dirección y frase de portada. Se guardan en la tabla `configuracion` (una sola fila, de lectura pública y edición solo para admins) y también salen en el comprobante de venta.
  - *Fotos y descripciones*: todos los productos con su foto; filtros "Sin foto" / "Sin descripción" y barra de progreso. Al tocar uno se abre su formulario para cambiar foto, descripción, nombre o precios.
- Para que el enlace funcione fuera de tu computadora la app tiene que estar publicada en internet.

## Tonos

- En el formulario de producto, **Tonos** permite cargar los colores con su stock (tabla `producto_tonos`). Si un producto tiene tonos, su stock es la suma de los tonos (lo mantiene un trigger en la base) y el campo Stock queda bloqueado.
- En **Nueva venta**, los productos con tonos muestran un botón por tono: cada tono es una línea distinta del carrito. `registrar_venta` exige el tono, lo descuenta de su stock y lo agrega al comprobante ("… - Tono Nude"); `anular_venta` lo devuelve a ese tono.
- En el **catálogo** se ven los nombres de los tonos (nunca su stock); al elegir uno, el mensaje de **Consultar** lo incluye.

## Catálogo: categorías, carrito y vista previa

- **Categorías**: cada producto tiene una categoría opcional (Labios, Ojos y cejas, Rostro, Skincare, Protección solar, Cabello, Cuerpo, Accesorios), que se elige en el formulario. El catálogo muestra una fila de íconos para filtrar; solo aparecen las categorías con productos. La lista está en `src/features/productos/categorias.ts` y en el check de la columna `productos.categoria`.
- **Carrito de compra**: si hay WhatsApp configurado, el cliente agrega productos (y tonos) al carrito, que se guarda en su teléfono (`localStorage`), y lo envía en **un solo mensaje** con cantidades, subtotales y total minorista. Sin WhatsApp, el catálogo no muestra el carrito.
- **Vista previa del enlace** (Open Graph): ver *Publicación en Netlify*.

## Reportes

- **Reportes** (`/reportes`) muestra lo vendido, el costo y la ganancia (o pérdida) de **hoy**, los **últimos 7 días**, **este mes** y el **total**, con ticket promedio, los 5 productos más vendidos del período y un gráfico de lo vendido por día (últimos 30 días, también como tabla).
- **Vendido** = productos menos descuentos (el envío se muestra aparte). **Ganancia** = vendido menos el precio de compra. Las ventas anuladas no cuentan. Se usa la hora de Paraguay.
- Cada línea de venta guarda `costo_unitario` (el precio de compra al momento de vender), así que cambiar después el precio de compra no altera los reportes. Lo calcula la función `public.reporte_ventas()` (solo administradores).

### Ventas anteriores a la app

- La tabla `ventas_anteriores` guarda **totales** de ventas registradas antes de usar la app (cantidad de ventas, vendido y costo), como saldo inicial, sin fechas. Hoy tiene 119 ventas, ₲ 9.090.571 vendido y ₲ 4.105.916 de ganancia.
- `reporte_ventas` los suma solo al período **Total** y sin filtros de pago, precio, entrega, marca ni categoría. No entran en Hoy, 7 días, Este mes, las fechas elegidas, el gráfico por día ni "Más vendidos"; la pantalla lo aclara.
- Se cargan o corrigen solo con acceso a la base (administradores); no hay pantalla para editarlos.

## Filtros

Cada sección tiene un botón **Filtros** (con la cantidad de filtros activos y "Limpiar"):

- **Ventas**: período (hoy, 7 días, mes, todo o **fechas** desde/hasta), cliente, método de pago, entrega, tipo de precio y estado (finalizadas, anuladas o todas). El resumen de arriba respeta los mismos filtros y todo queda en la URL.
- **Reportes**: fechas propias (agrega la tarjeta "Fechas elegidas"), categoría, marca, método de pago, tipo de precio y entrega. Con categoría o marca se cuentan solo esos productos, con su parte proporcional del descuento y sin envío (`reporte_ventas(p_desde, p_hasta, p_metodo_pago, p_tipo_precio, p_entrega, p_marca_id, p_categoria)`).
- **Productos**: además de marca, stock, margen, foto y precio: categoría, descripción y tonos.
- **Catálogo**: categoría, marca, rango de precio y orden.
- **Clientes**: orden (nombre, más compras, recientes), con/sin compras, teléfono y RUC/CI.
- **Marcas**: orden y con/sin productos.

## Publicación en Netlify

- `netlify.toml` tiene la compilación (`npm run build` → `dist/`), la regla para que todas las rutas carguen la app y los encabezados de caché.
- En Netlify, en *Site configuration → Environment variables*, cargá `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (las mismas del `.env`). Las usan la compilación y la Edge Function. Nunca subas ahí la clave secreta ni `SUPABASE_BD`.
- **Vista previa al compartir** (Open Graph): WhatsApp, Instagram y Facebook no ejecutan JavaScript, así que la Edge Function `netlify/edge-functions/vista-previa.ts` arma las etiquetas `og:*` **en cada pedido**:
  - `/` → datos generales del negocio · `/catalogo` → el catálogo (con `public/og-catalogo.png`).
  - `/catalogo/<id>` → el producto, leído de Supabase en ese momento: nombre, marca, precio minorista, descripción y su foto. Un producto nuevo o un cambio de foto o precio se ve al instante, **sin volver a compilar ni publicar**. Es el enlace del botón **Compartir** del detalle y del mensaje de **Consultar**. Los enlaces viejos `/catalogo?p=<id>` siguen funcionando.
  - La foto se entrega en JPG con Netlify Image CDN (`/.netlify/images`), que solo acepta las fotos del bucket `productos` de este proyecto (`[images]` en `netlify.toml`). Si cambiás de proyecto de Supabase, actualizá esa dirección.
  - Si Supabase no responde en 2,5 s, o el producto no existe, se muestra la vista previa del catálogo.
  - En `npm run dev` la función no corre. Para probarla en local: `npx netlify-cli dev`.
  - Para ver cómo queda (y refrescar una vista previa vieja con "Scrape Again"): [Sharing Debugger de Facebook](https://developers.facebook.com/tools/debug/), que sirve también para WhatsApp e Instagram.
