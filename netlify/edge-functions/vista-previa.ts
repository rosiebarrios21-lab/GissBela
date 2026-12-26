/**
 * Vista previa al compartir un enlace (WhatsApp, Instagram, Facebook...).
 *
 * Esas apps no ejecutan JavaScript: leen las etiquetas og:* del HTML que
 * devuelve el servidor. Esta Edge Function de Netlify toma el index.html de la
 * app y, en cada pedido, reemplaza el bloque entre <!-- og:inicio --> y
 * <!-- og:fin --> con las etiquetas de la página:
 *
 *   /                  datos generales del negocio
 *   /catalogo          el catálogo
 *   /catalogo/<id>     el producto, leído de Supabase en ese momento
 *                      (también /catalogo?p=<id>, los enlaces viejos)
 *
 * Así un producto nuevo o un cambio de foto o precio se ve al instante, sin
 * volver a compilar. La foto pasa por Netlify Image CDN para entregarla en JPG,
 * el formato que mejor muestran todas las apps (ver [images] en netlify.toml).
 *
 * Usa VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY de las variables del
 * sitio en Netlify (las mismas de la compilación). La clave es la pública: la
 * base solo deja leer al visitante anónimo las columnas del catálogo.
 */

declare const Netlify: { env: { get(nombre: string): string | undefined } }

type Contexto = { next(): Promise<Response> }

type Pagina = {
  titulo: string
  descripcion: string
  /** Ruta de la página, empezando con "/" */
  ruta: string
  /** Ruta en el sitio o dirección completa */
  imagen: string
  imagenAlt: string
  /** Medidas de la imagen, si se conocen */
  medidas?: { ancho: number; alto: number }
  precio?: number
}

type Producto = {
  id: number
  nombre: string
  descripcion: string | null
  foto_path: string | null
  precio_minorista: number
  marca: { nombre: string } | null
}

const BLOQUE = /<!-- og:inicio -->[\s\S]*?<!-- og:fin -->/
const NEGOCIO = "GissBela Bar Beauty"
const BUCKET_FOTOS = "productos"
const IMAGEN_GENERAL = {
  imagen: "/og-catalogo.png",
  medidas: { ancho: 1200, alto: 630 },
}

const INICIO: Pagina = {
  titulo: "GissBela · Bar Beauty",
  descripcion:
    "Maquillaje, skincare y cuidado personal. Mirá el catálogo y armá tu pedido por WhatsApp.",
  ruta: "/",
  ...IMAGEN_GENERAL,
  imagenAlt: "Logo de GissBela Bar Beauty",
}

const CATALOGO: Pagina = {
  titulo: "Catálogo GissBela · Bar Beauty",
  descripcion:
    "Maquillaje, skincare y cuidado personal. Mirá precios y armá tu pedido por WhatsApp.",
  ruta: "/catalogo",
  ...IMAGEN_GENERAL,
  imagenAlt: "Logo de GissBela Bar Beauty: catálogo de productos",
}

const miles = new Intl.NumberFormat("es-PY", {
  maximumFractionDigits: 0,
  useGrouping: "always",
})

const escapar = (t: string) =>
  t
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")

/** Recorta en la última palabra completa antes de `max` caracteres. */
function recortar(t: string, max: number) {
  const limpio = t.replace(/\s+/g, " ").trim()
  if (limpio.length <= max) return limpio
  return `${limpio.slice(0, max).replace(/\s+\S*$/, "")}…`
}

/** "Sin marca" es un comodín interno: no se muestra. */
const nombreMarca = (m: Producto["marca"]) =>
  !m?.nombre || /^sin marca$/i.test(m.nombre.trim()) ? null : m.nombre

async function leerProducto(id: number): Promise<Producto | null> {
  const supabase = Netlify.env.get("VITE_SUPABASE_URL")
  const clave = Netlify.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")
  if (!supabase || !clave) return null
  const select =
    "id,nombre,descripcion,foto_path,precio_minorista,marca:marcas(nombre)"
  try {
    const r = await fetch(
      `${supabase}/rest/v1/productos?select=${select}&id=eq.${id}`,
      { headers: { apikey: clave }, signal: AbortSignal.timeout(2500) }
    )
    if (!r.ok) return null
    const [producto] = (await r.json()) as Producto[]
    return producto ?? null
  } catch {
    // Supabase no respondió a tiempo: queda la vista previa del catálogo
    return null
  }
}

function paginaProducto(p: Producto, origen: string): Pagina {
  const marca = nombreMarca(p.marca)
  const detalle = p.descripcion?.trim()
    ? recortar(p.descripcion, 160)
    : "Consultanos por más detalles de este producto."
  let imagen: Pick<Pagina, "imagen" | "medidas"> = IMAGEN_GENERAL
  if (p.foto_path) {
    const supabase = Netlify.env.get("VITE_SUPABASE_URL")
    const foto = `${supabase}/storage/v1/object/public/${BUCKET_FOTOS}/${encodeURI(p.foto_path)}`
    const cdn = new URL("/.netlify/images", origen)
    cdn.search = new URLSearchParams({
      url: foto,
      w: "1200",
      h: "1200",
      fit: "contain",
      fm: "jpg",
      q: "80",
    }).toString()
    imagen = { imagen: cdn.toString() }
  }
  return {
    titulo: `${p.nombre}${marca ? ` · ${marca}` : ""} | GissBela`,
    descripcion: `₲ ${miles.format(p.precio_minorista)} · ${detalle}`,
    ruta: `/catalogo/${p.id}`,
    ...imagen,
    imagenAlt: p.nombre,
    precio: p.precio_minorista,
  }
}

async function paginaPara(url: URL): Promise<Pagina> {
  if (url.pathname === "/") return INICIO
  const id =
    Number(/^\/catalogo\/(\d+)\/?$/.exec(url.pathname)?.[1]) ||
    Number(url.searchParams.get("p"))
  if (!id) return CATALOGO
  const producto = await leerProducto(id)
  return producto ? paginaProducto(producto, url.origin) : CATALOGO
}

function etiquetas(p: Pagina, origen: string) {
  const url = new URL(p.ruta, origen).toString()
  const imagen = new URL(p.imagen, origen).toString()
  const propiedades: [string, string][] = [
    ["og:type", p.precio === undefined ? "website" : "product"],
    ["og:locale", "es_PY"],
    ["og:site_name", NEGOCIO],
    ["og:title", p.titulo],
    ["og:description", p.descripcion],
    ["og:url", url],
    ["og:image", imagen],
    ...(p.medidas
      ? ([
          ["og:image:width", String(p.medidas.ancho)],
          ["og:image:height", String(p.medidas.alto)],
        ] as [string, string][])
      : []),
    ["og:image:alt", p.imagenAlt],
  ]
  if (p.precio !== undefined)
    propiedades.push(
      ["product:price:amount", String(p.precio)],
      ["product:price:currency", "PYG"]
    )
  return [
    "<!-- og:inicio -->",
    `<title>${escapar(p.titulo)}</title>`,
    `<meta name="description" content="${escapar(p.descripcion)}" />`,
    `<link rel="canonical" href="${escapar(url)}" />`,
    ...propiedades.map(
      ([prop, valor]) =>
        `<meta property="${prop}" content="${escapar(valor)}" />`
    ),
    `<meta name="twitter:card" content="summary_large_image" />`,
    "<!-- og:fin -->",
  ].join("\n    ")
}

export default async function vistaPrevia(
  request: Request,
  context: Contexto
): Promise<Response> {
  const respuesta = await context.next()
  if (!respuesta.headers.get("content-type")?.includes("text/html"))
    return respuesta

  const url = new URL(request.url)
  const [html, pagina] = await Promise.all([respuesta.text(), paginaPara(url)])

  const headers = new Headers(respuesta.headers)
  // El contenido cambió: sin validadores del index.html original
  for (const h of ["content-length", "etag", "last-modified"]) headers.delete(h)
  headers.set("cache-control", "public, max-age=0, must-revalidate")
  return new Response(html.replace(BLOQUE, etiquetas(pagina, url.origin)), {
    status: respuesta.status,
    headers,
  })
}

export const config = {
  path: ["/", "/catalogo", "/catalogo/*"],
}
