import * as React from "react"
import { useNavigate, useParams, useSearchParams } from "react-router"
import {
  CheckIcon,
  LayoutGridIcon,
  MessageCircleIcon,
  MinusIcon,
  PlusIcon,
  ShoppingCartIcon,
  PackageIcon,
  PaletteIcon,
  SearchIcon,
  Share2Icon,
  XIcon,
} from "lucide-react"

import { enlaceWhatsapp } from "@/features/clientes/whatsapp"
import {
  enlaceCatalogo,
  useCatalogo,
  type ProductoCatalogo,
} from "@/features/catalogo/api"
import {
  useConfiguracionActual,
  usuarioInstagram,
} from "@/features/catalogo/configuracion"
import { CarritoCatalogo } from "@/features/catalogo/CarritoCatalogo"
import { usePedido } from "@/features/catalogo/usePedido"
import { categorias } from "@/features/productos/categorias"
import { negocio } from "@/features/ventas/negocio"
import { formatoGs } from "@/lib/formato"
import { urlFoto } from "@/lib/supabase"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"

const ORDENES = {
  nombre: "Nombre (A-Z)",
  "precio-asc": "Menor precio",
  "precio-desc": "Mayor precio",
  marca: "Marca",
} as const
type Orden = keyof typeof ORDENES

const TODAS = "todas"

/** Minusculas y sin tildes, para buscar "acne" y encontrar "Antiacné". */
const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

/** Rangos de precio minorista para el filtro del catalogo. */
const RANGOS_PRECIO = {
  [TODAS]: { etiqueta: "Todos los precios", min: 0, max: Infinity },
  "hasta-20": { etiqueta: "Hasta ₲ 20.000", min: 0, max: 20000 },
  "20-50": { etiqueta: "₲ 20.000 a 50.000", min: 20001, max: 50000 },
  "mas-50": { etiqueta: "Más de ₲ 50.000", min: 50001, max: Infinity },
} as const
type RangoPrecio = keyof typeof RANGOS_PRECIO
const enRango = (precio: number, r: RangoPrecio) =>
  precio >= RANGOS_PRECIO[r].min && precio <= RANGOS_PRECIO[r].max

function mensajeConsulta(p: ProductoCatalogo, tono?: string | null) {
  const que = tono ? `${p.nombre} (tono ${tono})` : p.nombre
  return `¡Hola! Quiero consultar por: ${que}\n${enlaceCatalogo(p.id)}`
}

// ---------------------------------------------------------------------------

/**
 * Catalogo para clientes.
 * - Publico (/catalogo): pagina completa con portada, pie y boton de WhatsApp.
 * - Panel (enPanel): la misma vista dentro del panel, como vista previa.
 */
export function CatalogoPage({ enPanel = false }: { enPanel?: boolean }) {
  const { data: productos, isPending, isError, refetch } = useCatalogo()
  const config = useConfiguracionActual()
  const pedido = usePedido(productos)
  // El carrito solo tiene sentido si hay WhatsApp para recibir el pedido
  const conCarrito = !!enlaceWhatsapp(config.whatsapp)
  const enCarrito = React.useMemo(() => {
    const m = new Map<number, number>()
    for (const i of pedido.items)
      m.set(i.producto.id, (m.get(i.producto.id) ?? 0) + i.cantidad)
    return m
  }, [pedido.items])
  function agregarAlCarrito(
    p: ProductoCatalogo,
    tono: string | null,
    cantidad = 1
  ) {
    pedido.agregar(p.id, tono, cantidad)
    toast.success("Agregado al carrito", {
      description: tono ? `${p.nombre} · Tono ${tono}` : p.nombre,
      duration: 1800,
    })
  }
  const instagram = usuarioInstagram(config.instagram)
  const [params, setParams] = useSearchParams()
  const [texto, setTexto] = React.useState("")
  const [marca, setMarca] = React.useState(TODAS)
  const [categoria, setCategoria] = React.useState<string | null>(null)
  const [orden, setOrden] = React.useState<Orden>("nombre")
  const [precio, setPrecio] = React.useState<RangoPrecio>(TODAS)

  React.useEffect(() => {
    if (enPanel) return
    const anterior = document.title
    document.title = `Catálogo · ${negocio.nombre}`
    return () => {
      document.title = anterior
    }
  }, [enPanel])

  const marcas = React.useMemo(
    () =>
      [...new Set((productos ?? []).map((p) => p.marca).filter(Boolean))]
        .map(String)
        .sort((a, b) => a.localeCompare(b, "es")),
    [productos]
  )

  const visibles = React.useMemo(() => {
    const q = normalizar(texto.trim())
    const lista = (productos ?? []).filter(
      (p) =>
        (marca === TODAS || p.marca === marca) &&
        (!categoria || p.categoria === categoria) &&
        enRango(p.precio_minorista, precio) &&
        (!q ||
          normalizar(
            `${p.nombre} ${p.marca ?? ""} ${p.descripcion ?? ""} ${p.tonos.join(" ")}`
          ).includes(q))
    )
    const porNombre = (a: ProductoCatalogo, b: ProductoCatalogo) =>
      a.nombre.localeCompare(b.nombre, "es")
    return lista.sort((a, b) => {
      if (orden === "precio-asc")
        return a.precio_minorista - b.precio_minorista || porNombre(a, b)
      if (orden === "precio-desc")
        return b.precio_minorista - a.precio_minorista || porNombre(a, b)
      if (orden === "marca")
        return (
          (a.marca ?? "").localeCompare(b.marca ?? "", "es") || porNombre(a, b)
        )
      return porNombre(a, b)
    })
  }, [productos, texto, marca, categoria, precio, orden])

  // Solo las categorias que tienen productos
  const categoriasConProductos = React.useMemo(
    () =>
      categorias
        .map((c) => ({
          ...c,
          cantidad: (productos ?? []).filter((p) => p.categoria === c.valor)
            .length,
        }))
        .filter((c) => c.cantidad > 0),
    [productos]
  )

  // Publico: el producto abierto va en la ruta (/catalogo/<id>), que es el
  // enlace que se comparte. En el panel, en ?p=<id>. ?p= sigue funcionando
  // en el publico para los enlaces viejos.
  const navigate = useNavigate()
  const { id: idRuta } = useParams()
  const idAbierto = Number(params.get("p")) || Number(idRuta) || null
  const abierto = productos?.find((p) => p.id === idAbierto) ?? null
  const abrir = (id: number | null) => {
    if (enPanel) {
      setParams(
        (prev) => {
          const sig = new URLSearchParams(prev)
          if (id) sig.set("p", String(id))
          else sig.delete("p")
          return sig
        },
        { replace: !id, preventScrollReset: true }
      )
      return
    }
    const sig = new URLSearchParams(params)
    sig.delete("p")
    const busqueda = sig.size ? `?${sig}` : ""
    navigate(`/catalogo${id ? `/${id}` : ""}${busqueda}`, {
      replace: !id,
      preventScrollReset: true,
    })
  }

  const hayFiltros =
    texto.trim() !== "" || marca !== TODAS || !!categoria || precio !== TODAS
  const whatsappGeneral = enlaceWhatsapp(
    config.whatsapp,
    `¡Hola! Vi el catálogo de ${negocio.nombre} y quiero hacer una consulta.`
  )

  return (
    <div
      className={cn(
        "bg-background text-foreground",
        enPanel ? "rounded-xl border shadow-sm" : "min-h-svh"
      )}
    >
      {/* Portada */}
      <header
        className={cn(
          "relative overflow-hidden bg-[#3d0605] text-white",
          enPanel ? "rounded-t-xl" : "pt-safe"
        )}
      >
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#a2161a_0%,transparent_65%)] opacity-80"
        />
        <div className="relative mx-auto flex max-w-3xl flex-col items-center px-4 pt-8 pb-10 text-center md:pt-12 md:pb-14">
          <img
            src="/logo-labios.png"
            alt=""
            className="w-28 drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)] md:w-36"
          />
          <h1 className="mt-2 flex items-baseline gap-1.5 text-5xl md:text-6xl">
            <span className="font-giss">Giss</span>
            <span className="font-bela">Bela</span>
          </h1>
          <p className="mt-1 font-heading text-xs font-semibold tracking-[0.45em] uppercase opacity-85">
            {negocio.subtitulo}
          </p>
          {config.lema && (
            <p className="mt-4 max-w-md font-heading text-base text-white/90 md:text-lg">
              “{config.lema}”
            </p>
          )}

          <label className="relative mt-6 w-full max-w-xl">
            <span className="sr-only">Buscar productos</span>
            <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Buscar labial, crema, sérum..."
              className="h-12 w-full rounded-full border-0 bg-white pr-4 pl-12 text-base text-foreground shadow-lg outline-none placeholder:text-muted-foreground focus-visible:ring-4 focus-visible:ring-white/40"
            />
          </label>
        </div>
      </header>

      {/* Categorias: fila de iconos que se desliza de costado */}
      {categoriasConProductos.length > 0 && (
        <nav
          aria-label="Categorías"
          className="mx-auto max-w-6xl [scrollbar-width:none] overflow-x-auto px-4 pt-5 pb-3 [&::-webkit-scrollbar]:hidden"
        >
          <ul className="flex w-max gap-3 sm:gap-5">
            {[
              {
                valor: null,
                nombre: "Todo",
                icono: LayoutGridIcon,
                cantidad: productos?.length ?? 0,
              },
              ...categoriasConProductos,
            ].map((c) => {
              const activa = categoria === c.valor
              return (
                <li key={c.valor ?? "todo"}>
                  <button
                    type="button"
                    onClick={() => setCategoria(c.valor)}
                    aria-pressed={activa}
                    className="group flex w-18 flex-col items-center gap-1.5 text-center outline-none"
                  >
                    <span
                      className={cn(
                        "grid size-15 place-items-center rounded-full border-2 bg-card shadow-sm transition-all group-hover:border-primary/50 group-focus-visible:ring-3 group-focus-visible:ring-ring/50",
                        activa
                          ? "border-primary bg-primary text-primary-foreground shadow-md"
                          : "border-primary/15 text-primary"
                      )}
                    >
                      <c.icono className="size-6" />
                    </span>
                    <span
                      className={cn(
                        "text-xs leading-tight",
                        activa
                          ? "font-semibold text-primary"
                          : "text-muted-foreground"
                      )}
                    >
                      {c.nombre}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
      )}

      {/* Filtros */}
      <div
        className={cn(
          "sticky z-20 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80",
          // En el panel queda debajo del encabezado fijo del panel
          enPanel ? "top-[calc(3.5rem+env(safe-area-inset-top))]" : "top-0"
        )}
      >
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-2 px-4 py-3 sm:flex">
          <Select value={marca} onValueChange={setMarca}>
            <SelectTrigger
              className="col-span-2 w-full min-w-0 flex-1 bg-card sm:max-w-56"
              aria-label="Marca"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>Todas las marcas</SelectItem>
              {marcas.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={precio}
            onValueChange={(v) => setPrecio(v as RangoPrecio)}
          >
            <SelectTrigger
              className="w-full min-w-0 flex-1 bg-card sm:max-w-48"
              aria-label="Precio"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(RANGOS_PRECIO).map(([valor, r]) => (
                <SelectItem key={valor} value={valor}>
                  {r.etiqueta}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={orden} onValueChange={(v) => setOrden(v as Orden)}>
            <SelectTrigger
              className="w-full min-w-0 flex-1 bg-card sm:max-w-48"
              aria-label="Ordenar por"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(ORDENES).map(([valor, etiqueta]) => (
                <SelectItem key={valor} value={valor}>
                  {etiqueta}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div
        className={cn(
          "mx-auto max-w-6xl px-4 pt-5",
          // Lugar para la barra flotante "Ver carrito"
          enPanel ? (pedido.unidades > 0 ? "pb-24" : "pb-6") : "pb-28"
        )}
      >
        {isError ? (
          <div className="flex flex-col items-center gap-3 py-20 text-center">
            <p className="text-muted-foreground">
              No pudimos cargar el catálogo. Revisá tu conexión.
            </p>
            <Button variant="outline" onClick={() => refetch()}>
              Reintentar
            </Button>
          </div>
        ) : (
          <>
            <div className="mb-4 flex min-h-8 items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {isPending
                  ? "Cargando productos..."
                  : `${visibles.length} ${visibles.length === 1 ? "producto" : "productos"}`}
              </p>
              {hayFiltros && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setTexto("")
                    setMarca(TODAS)
                    setCategoria(null)
                    setPrecio(TODAS)
                  }}
                >
                  <XIcon data-icon="inline-start" />
                  Limpiar filtros
                </Button>
              )}
            </div>

            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {isPending
                ? Array.from({ length: 8 }, (_, i) => (
                    <li
                      key={i}
                      className="overflow-hidden rounded-xl border bg-card"
                    >
                      <Skeleton className="aspect-square rounded-none" />
                      <div className="flex flex-col gap-2 p-3">
                        <Skeleton className="h-3 w-1/2" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-6 w-2/3" />
                      </div>
                    </li>
                  ))
                : visibles.map((p) => (
                    <li key={p.id}>
                      <TarjetaProducto
                        producto={p}
                        onAbrir={() => abrir(p.id)}
                        conCarrito={conCarrito}
                        enCarrito={enCarrito.get(p.id) ?? 0}
                        onAgregar={() => agregarAlCarrito(p, null)}
                      />
                    </li>
                  ))}
            </ul>

            {!isPending && visibles.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-16 text-center text-muted-foreground">
                <PackageIcon className="size-10 opacity-40" />
                <p>No encontramos productos con esa búsqueda.</p>
              </div>
            )}
          </>
        )}
      </div>

      {!enPanel && (
        <footer className="border-t bg-[#3d0605] pb-safe text-white/85">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-1 px-4 py-6 text-center text-sm">
            <p className="font-heading font-semibold">
              © {new Date().getFullYear()} {negocio.nombre} ·{" "}
              {negocio.subtitulo}
            </p>
            {instagram && (
              <a
                href={`https://instagram.com/${instagram}`}
                target="_blank"
                rel="noreferrer"
                className="underline-offset-4 hover:underline"
              >
                @{instagram}
              </a>
            )}
            {config.direccion && <p>{config.direccion}</p>}
            <p className="text-xs text-white/60">
              Precios en guaraníes, sujetos a disponibilidad.
            </p>
          </div>
        </footer>
      )}

      {conCarrito && (
        <CarritoCatalogo
          pedido={pedido}
          whatsapp={config.whatsapp}
          enPanel={enPanel}
        />
      )}

      {!enPanel && whatsappGeneral && pedido.unidades === 0 && (
        <a
          href={whatsappGeneral}
          target="_blank"
          rel="noreferrer"
          aria-label="Escribinos por WhatsApp"
          className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 grid size-14 place-items-center rounded-full bg-[#25d366] text-white shadow-lg transition-transform hover:scale-105"
        >
          <MessageCircleIcon className="size-7" />
        </a>
      )}

      <DetalleProducto
        producto={abierto}
        onCerrar={() => abrir(null)}
        conCarrito={conCarrito}
        onAgregar={(p, tono, cantidad) => {
          agregarAlCarrito(p, tono, cantidad)
          abrir(null)
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------

function Foto({
  producto,
  className,
}: {
  producto: ProductoCatalogo
  className?: string
}) {
  const src = urlFoto(producto.foto_path)
  return (
    <div
      className={cn(
        "relative aspect-square overflow-hidden bg-muted",
        className
      )}
    >
      {src ? (
        <img
          src={src}
          alt={producto.nombre}
          loading="lazy"
          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="grid size-full place-items-center bg-[radial-gradient(circle,#fff_0%,var(--muted)_70%)]">
          <img
            src="/logo-labios.png"
            alt=""
            className="w-1/2 opacity-25 grayscale"
          />
        </div>
      )}
    </div>
  )
}

function Precios({
  producto,
  grande,
}: {
  producto: ProductoCatalogo
  grande?: boolean
}) {
  return (
    <dl className="flex flex-col gap-0.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <dt className="text-[0.65rem] font-semibold tracking-wider text-muted-foreground uppercase">
          Minorista
        </dt>
        <dd
          className={cn(
            "font-heading font-bold whitespace-nowrap text-primary tabular-nums",
            grande ? "text-2xl" : "text-lg"
          )}
        >
          {formatoGs(producto.precio_minorista)}
        </dd>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <dt className="text-[0.65rem] font-semibold tracking-wider text-muted-foreground uppercase">
          Mayorista
        </dt>
        <dd
          className={cn(
            "font-heading font-semibold whitespace-nowrap tabular-nums",
            grande ? "text-lg" : "text-sm"
          )}
        >
          {formatoGs(producto.precio_mayorista)}
        </dd>
      </div>
    </dl>
  )
}

function BotonConsultar({
  producto,
  tono,
  variante = "default",
  className,
}: {
  producto: ProductoCatalogo
  tono?: string | null
  variante?: "default" | "outline"
  className?: string
}) {
  const { whatsapp } = useConfiguracionActual()
  const href = enlaceWhatsapp(whatsapp, mensajeConsulta(producto, tono))
  if (!href) return null
  return (
    <Button asChild variant={variante} className={className}>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
      >
        <MessageCircleIcon data-icon="inline-start" />
        Consultar
      </a>
    </Button>
  )
}

function TarjetaProducto({
  producto,
  onAbrir,
  conCarrito,
  enCarrito,
  onAgregar,
}: {
  producto: ProductoCatalogo
  onAbrir: () => void
  conCarrito: boolean
  enCarrito: number
  onAgregar: () => void
}) {
  const conTonos = producto.tonos.length > 0
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md">
      <button
        type="button"
        onClick={onAbrir}
        className="flex flex-1 flex-col text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={`Ver ${producto.nombre}`}
      >
        <Foto producto={producto} />
        <div className="flex flex-1 flex-col gap-1 p-3 pb-2">
          {producto.marca && (
            <p className="truncate text-[0.7rem] font-semibold tracking-wider text-primary uppercase">
              {producto.marca}
            </p>
          )}
          <h2 className="line-clamp-2 font-heading text-[0.95rem] leading-snug font-semibold">
            {producto.nombre}
          </h2>
          {producto.descripcion && (
            <p className="line-clamp-2 text-xs text-muted-foreground">
              {producto.descripcion}
            </p>
          )}
          {producto.tonos.length > 0 && (
            <p className="flex items-center gap-1 text-xs font-medium text-foreground/80">
              <PaletteIcon className="size-3.5 text-primary" />
              {producto.tonos.length}{" "}
              {producto.tonos.length === 1 ? "tono" : "tonos"}
            </p>
          )}
          <div className="mt-auto pt-2">
            <Precios producto={producto} />
          </div>
        </div>
      </button>
      {conCarrito ? (
        <Button
          variant={enCarrito ? "outline" : "default"}
          className={cn(
            "mx-3 mb-3",
            enCarrito && "border-primary text-primary"
          )}
          // Con tonos, se elige el tono en el detalle
          onClick={conTonos ? onAbrir : onAgregar}
        >
          {enCarrito ? (
            <CheckIcon data-icon="inline-start" />
          ) : (
            <ShoppingCartIcon data-icon="inline-start" />
          )}
          {conTonos
            ? enCarrito
              ? `En carrito (${enCarrito})`
              : "Elegir tono"
            : enCarrito
              ? `En carrito (${enCarrito})`
              : "Agregar"}
        </Button>
      ) : (
        <BotonConsultar producto={producto} className="mx-3 mb-3" />
      )}
    </article>
  )
}

/** Comparte el enlace del producto (con su foto y precio en la vista previa). */
function BotonCompartir({ producto }: { producto: ProductoCatalogo }) {
  async function compartir() {
    const url = enlaceCatalogo(producto.id)
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: producto.nombre,
          text: `${producto.nombre} en ${negocio.nombre}`,
          url,
        })
      } catch {
        // El cliente cerro el menu de compartir: no es un error
      }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Enlace copiado", { description: url, duration: 2500 })
    } catch {
      toast.error("No se pudo copiar el enlace")
    }
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      className="self-center"
      onClick={compartir}
    >
      <Share2Icon data-icon="inline-start" />
      Compartir
    </Button>
  )
}

function DetalleProducto({
  producto,
  onCerrar,
  conCarrito,
  onAgregar,
}: {
  producto: ProductoCatalogo | null
  onCerrar: () => void
  conCarrito: boolean
  onAgregar: (
    p: ProductoCatalogo,
    tono: string | null,
    cantidad: number
  ) => void
}) {
  const [cantidad, setCantidad] = React.useState(1)
  // Mantiene el ultimo producto mientras se cierra el dialogo (animacion)
  const [ultimo, setUltimo] = React.useState(producto)
  if (producto && producto !== ultimo) setUltimo(producto)
  const p = producto ?? ultimo
  const [tono, setTono] = React.useState<string | null>(null)
  // Al abrir otro producto, se limpia el tono elegido
  const [idTono, setIdTono] = React.useState(p?.id)
  if (p?.id !== idTono) {
    setIdTono(p?.id)
    setTono(null)
    setCantidad(1)
  }
  const faltaTono = !!p && p.tonos.length > 0 && !tono

  return (
    <Dialog open={!!producto} onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent className="max-h-[92svh] gap-0 overflow-y-auto p-0 sm:max-w-3xl">
        {p && (
          <div className="grid sm:grid-cols-2">
            <Foto producto={p} className="sm:aspect-auto sm:min-h-full" />
            <div className="flex flex-col gap-3 p-5">
              {p.marca && (
                <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                  {p.marca}
                </p>
              )}
              <DialogTitle className="font-heading text-xl leading-snug">
                {p.nombre}
              </DialogTitle>
              <DialogDescription className="whitespace-pre-line">
                {p.descripcion ||
                  "Consultanos por más detalles de este producto."}
              </DialogDescription>
              {p.tonos.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Tonos disponibles
                  </p>
                  <div
                    className="flex flex-wrap gap-1.5"
                    role="radiogroup"
                    aria-label="Elegí un tono"
                  >
                    {p.tonos.map((t) => (
                      <button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={tono === t}
                        onClick={() => setTono(tono === t ? null : t)}
                        className={cn(
                          "h-8 rounded-full border px-3 text-sm transition-colors hover:bg-muted",
                          tono === t &&
                            "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
                        )}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-auto rounded-lg bg-muted/60 p-3">
                <Precios producto={p} grande />
              </div>
              {conCarrito ? (
                <div className="flex flex-col gap-2">
                  <div className="flex gap-2">
                    <div
                      className="flex items-center rounded-lg border"
                      role="group"
                      aria-label="Cantidad"
                    >
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Restar uno"
                        disabled={cantidad <= 1}
                        onClick={() => setCantidad((c) => c - 1)}
                      >
                        <MinusIcon />
                      </Button>
                      <span className="w-8 text-center font-semibold tabular-nums">
                        {cantidad}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Sumar uno"
                        disabled={cantidad >= 99}
                        onClick={() => setCantidad((c) => c + 1)}
                      >
                        <PlusIcon />
                      </Button>
                    </div>
                    <Button
                      className="flex-1"
                      disabled={faltaTono}
                      onClick={() => onAgregar(p, tono, cantidad)}
                    >
                      <ShoppingCartIcon data-icon="inline-start" />
                      Agregar al carrito
                    </Button>
                  </div>
                  {faltaTono && (
                    <p className="text-center text-xs text-muted-foreground">
                      Elegí un tono para agregarlo.
                    </p>
                  )}
                  <BotonConsultar
                    producto={p}
                    tono={tono}
                    variante="outline"
                    className="w-full"
                  />
                </div>
              ) : (
                <BotonConsultar producto={p} tono={tono} className="w-full" />
              )}
              <BotonCompartir producto={p} />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
