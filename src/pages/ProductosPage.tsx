import * as React from "react"
import { toast } from "sonner"
import {
  MoreHorizontalIcon,
  PackageIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"

import { ConfirmarEliminacion } from "@/components/ConfirmarEliminacion"
import { useMarcas } from "@/features/marcas/api"
import {
  MARGEN_BAJO_PCT,
  STOCK_BAJO,
  TAMANOS_PAGINA,
  useEliminarProducto,
  useProductos,
  type ProductoConMarca,
} from "@/features/productos/api"
import { BarraFiltros } from "@/features/productos/BarraFiltros"
import { EncabezadoOrdenable } from "@/components/EncabezadoOrdenable"
import { ProductoFormDialog } from "@/features/productos/ProductoFormDialog"
import { useFiltrosProductos } from "@/features/productos/useFiltrosProductos"
import { formatoGs, formatoMiles, mensajeDeError } from "@/lib/formato"
import { urlFoto } from "@/lib/supabase"
import { cn } from "@/lib/utils"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const formatoPct = new Intl.NumberFormat("es-PY", { maximumFractionDigits: 1 })

function CeldaMargen({ p }: { p: ProductoConMarca }) {
  const perdida = (p.margen_minorista ?? 0) < 0 || (p.margen_mayorista ?? 0) < 0
  if (perdida) {
    return (
      <Badge
        variant="destructive"
        title="El precio de venta es menor al de compra"
      >
        Bajo costo
      </Badge>
    )
  }
  if (p.margen_minorista_pct === null)
    return <span className="text-muted-foreground">—</span>
  const bajo = p.margen_minorista_pct < MARGEN_BAJO_PCT
  return (
    <span
      className={bajo ? "font-medium text-primary" : undefined}
      title={`Ganancia minorista: ${formatoGs(p.margen_minorista ?? 0)} · mayorista: ${formatoGs(p.margen_mayorista ?? 0)}`}
    >
      {formatoPct.format(p.margen_minorista_pct)} %
    </span>
  )
}

function CeldaStock({ stock }: { stock: number }) {
  if (stock === 0) return <Badge variant="destructive">Sin stock</Badge>
  if (stock <= STOCK_BAJO)
    return <Badge variant="outline">{formatoMiles(stock)} · bajo</Badge>
  return <>{formatoMiles(stock)}</>
}

function Miniatura({
  p,
  className,
}: {
  p: ProductoConMarca
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground",
        className
      )}
    >
      {p.foto_path ? (
        <img
          src={urlFoto(p.foto_path)!}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <PackageIcon className="size-4" />
      )}
    </div>
  )
}

function AccionesProducto({
  p,
  onEditar,
  onEliminar,
}: {
  p: ProductoConMarca
  onEditar: () => void
  onEliminar: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Acciones de ${p.nombre}`}
        >
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={onEditar}>
            <PencilIcon />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={onEliminar}>
            <Trash2Icon />
            Eliminar
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Vista de celular: una tarjeta por producto; tocarla abre la edición. */
function TarjetaProducto({
  p,
  onEditar,
  onEliminar,
}: {
  p: ProductoConMarca
  onEditar: () => void
  onEliminar: () => void
}) {
  return (
    <li className="relative flex flex-wrap gap-3 rounded-xl border bg-card p-3 transition-colors active:bg-muted/60">
      <Miniatura p={p} className="size-16 rounded-lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pr-8">
        <button
          type="button"
          onClick={onEditar}
          className="text-left leading-snug font-medium after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
        >
          <span className="line-clamp-2">{p.nombre}</span>
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{p.marca?.nombre}</Badge>
          <CeldaStock stock={p.stock} />
        </div>
      </div>
      {/* A todo el ancho de la tarjeta: al lado de la foto los precios se encimaban. */}
      <dl className="grid w-full grid-cols-[repeat(3,minmax(max-content,1fr))] gap-x-3 text-xs whitespace-nowrap">
        <div>
          <dt className="text-muted-foreground">Minorista</dt>
          <dd className="text-sm font-semibold tabular-nums">
            {formatoGs(p.precio_minorista)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Mayorista</dt>
          <dd className="text-sm tabular-nums">
            {formatoGs(p.precio_mayorista)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Margen</dt>
          <dd className="text-sm tabular-nums">
            <CeldaMargen p={p} />
          </dd>
        </div>
      </dl>
      {/* Por encima del área tocable de la tarjeta */}
      <div className="absolute top-2 right-2 z-10">
        <AccionesProducto p={p} onEditar={onEditar} onEliminar={onEliminar} />
      </div>
    </li>
  )
}

export function ProductosPage() {
  const {
    filtros,
    cambiar,
    ordenarPor,
    cantidadFiltrosPanel,
    hayFiltros,
    limpiar,
  } = useFiltrosProductos()
  const { data, isPending, isFetching, error } = useProductos(filtros)
  const { data: marcas = [] } = useMarcas()
  const eliminar = useEliminarProducto()

  const [formAbierto, setFormAbierto] = React.useState(false)
  const [editando, setEditando] = React.useState<ProductoConMarca | null>(null)
  const [aEliminar, setAEliminar] = React.useState<ProductoConMarca | null>(
    null
  )

  const total = data?.total ?? 0
  const paginas = Math.max(1, Math.ceil(total / filtros.porPagina))

  // Si la pagina actual quedo fuera de rango (por borrar o filtrar), retroceder.
  React.useEffect(() => {
    if (data && filtros.pagina > paginas) cambiar({ pagina: paginas })
  }, [data, filtros.pagina, paginas, cambiar])

  function abrirNuevo() {
    setEditando(null)
    setFormAbierto(true)
  }

  async function confirmarEliminar() {
    if (!aEliminar) return
    try {
      await eliminar.mutateAsync(aEliminar)
      toast.success("Producto eliminado")
    } catch (e) {
      toast.error(mensajeDeError(e))
      throw e
    }
  }

  const desde = total === 0 ? 0 : (filtros.pagina - 1) * filtros.porPagina + 1
  const hasta = Math.min(filtros.pagina * filtros.porPagina, total)
  const orden = {
    ordenActual: filtros.orden,
    asc: filtros.asc,
    onOrdenar: ordenarPor,
  }
  const sinProductos = total === 0 && !hayFiltros && !isPending

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <BarraFiltros
          filtros={filtros}
          cambiar={cambiar}
          marcas={marcas}
          cantidadFiltrosPanel={cantidadFiltrosPanel}
          hayFiltros={hayFiltros}
          limpiar={limpiar}
          total={total}
        />
        <Button onClick={abrirNuevo} className="ml-auto hidden md:inline-flex">
          <PlusIcon data-icon="inline-start" />
          Nuevo producto
        </Button>
      </div>

      {/* Celular: boton flotante para crear, sobre la navegacion inferior */}
      <Button
        onClick={abrirNuevo}
        size="icon-lg"
        aria-label="Nuevo producto"
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-full shadow-lg md:hidden"
      >
        <PlusIcon className="size-6" />
      </Button>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar los productos</AlertTitle>
          <AlertDescription>{mensajeDeError(error)}</AlertDescription>
        </Alert>
      ) : isPending ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-24 w-full rounded-xl md:h-14 md:rounded-lg"
            />
          ))}
        </div>
      ) : sinProductos ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PackageIcon />
            </EmptyMedia>
            <EmptyTitle>Todavía no hay productos</EmptyTitle>
            <EmptyDescription>
              {marcas.length === 0
                ? "Primero creá una marca (podés hacerlo desde el formulario del producto)."
                : "Cargá el primer producto."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={abrirNuevo}>
              <PlusIcon data-icon="inline-start" />
              Nuevo producto
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div
            className="text-sm text-muted-foreground md:hidden"
            aria-live="polite"
          >
            {total === 0
              ? "Sin resultados"
              : `${total} ${total === 1 ? "producto" : "productos"}`}
          </div>
          {data.productos.length === 0 ? (
            <div className="rounded-xl border p-6 text-center text-sm text-muted-foreground md:hidden">
              Ningún producto coincide con los filtros.{" "}
              <Button variant="link" className="h-auto p-0" onClick={limpiar}>
                Limpiar filtros
              </Button>
            </div>
          ) : (
            <ul
              className="flex flex-col gap-2 transition-opacity aria-busy:opacity-60 md:hidden"
              aria-busy={isFetching}
            >
              {data.productos.map((p) => (
                <TarjetaProducto
                  key={p.id}
                  p={p}
                  onEditar={() => {
                    setEditando(p)
                    setFormAbierto(true)
                  }}
                  onEliminar={() => setAEliminar(p)}
                />
              ))}
            </ul>
          )}

          <div
            className="hidden rounded-lg border transition-opacity aria-busy:opacity-60 md:block"
            aria-busy={isFetching}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-14">
                    <span className="sr-only">Foto</span>
                  </TableHead>
                  <EncabezadoOrdenable
                    columna="nombre"
                    etiqueta="Producto"
                    {...orden}
                  />
                  <EncabezadoOrdenable
                    columna="marca"
                    etiqueta="Marca"
                    {...orden}
                  />
                  <EncabezadoOrdenable
                    columna="precio_compra"
                    etiqueta="Compra"
                    alineacion="derecha"
                    {...orden}
                  />
                  <EncabezadoOrdenable
                    columna="precio_minorista"
                    etiqueta="Minorista"
                    alineacion="derecha"
                    {...orden}
                  />
                  <EncabezadoOrdenable
                    columna="precio_mayorista"
                    etiqueta="Mayorista"
                    alineacion="derecha"
                    {...orden}
                  />
                  <EncabezadoOrdenable
                    columna="margen_minorista_pct"
                    etiqueta="Margen"
                    alineacion="derecha"
                    {...orden}
                  />
                  <EncabezadoOrdenable
                    columna="stock"
                    etiqueta="Stock"
                    alineacion="derecha"
                    {...orden}
                  />
                  <TableHead className="w-12">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.productos.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="h-24 text-center text-muted-foreground"
                    >
                      Ningún producto coincide con los filtros.{" "}
                      <Button
                        variant="link"
                        className="h-auto p-0"
                        onClick={limpiar}
                      >
                        Limpiar filtros
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : (
                  data.productos.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <Miniatura p={p} className="size-10" />
                      </TableCell>
                      <TableCell className="max-w-72">
                        <div className="truncate font-medium" title={p.nombre}>
                          {p.nombre}
                        </div>
                        {p.descripcion && (
                          <div className="truncate text-xs text-muted-foreground">
                            {p.descripcion}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{p.marca?.nombre}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground tabular-nums">
                        {formatoGs(p.precio_compra)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatoGs(p.precio_minorista)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatoGs(p.precio_mayorista)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <CeldaMargen p={p} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <CeldaStock stock={p.stock} />
                      </TableCell>
                      <TableCell>
                        <AccionesProducto
                          p={p}
                          onEditar={() => {
                            setEditando(p)
                            setFormAbierto(true)
                          }}
                          onEliminar={() => setAEliminar(p)}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col items-center gap-3 md:flex-row md:justify-between">
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <span>
                {total === 0
                  ? "Sin resultados"
                  : `Mostrando ${desde}–${hasta} de ${total}`}
              </span>
              <Select
                value={String(filtros.porPagina)}
                onValueChange={(v) => cambiar({ por: v === "20" ? null : v })}
              >
                <SelectTrigger
                  size="sm"
                  className="w-auto"
                  aria-label="Filas por página"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {TAMANOS_PAGINA.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n} por página
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            {paginas > 1 && (
              <Pagination className="mx-0 w-auto">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      text="Anterior"
                      aria-disabled={filtros.pagina <= 1}
                      className={
                        filtros.pagina <= 1
                          ? "pointer-events-none opacity-50"
                          : undefined
                      }
                      onClick={(e) => {
                        e.preventDefault()
                        cambiar({ pagina: filtros.pagina - 1 })
                      }}
                    />
                  </PaginationItem>
                  <PaginationItem>
                    <span className="px-2 text-sm text-muted-foreground">
                      Página {filtros.pagina} de {paginas}
                    </span>
                  </PaginationItem>
                  <PaginationItem>
                    <PaginationNext
                      href="#"
                      text="Siguiente"
                      aria-disabled={filtros.pagina >= paginas}
                      className={
                        filtros.pagina >= paginas
                          ? "pointer-events-none opacity-50"
                          : undefined
                      }
                      onClick={(e) => {
                        e.preventDefault()
                        cambiar({ pagina: filtros.pagina + 1 })
                      }}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            )}
          </div>
        </>
      )}

      <ProductoFormDialog
        open={formAbierto}
        onOpenChange={setFormAbierto}
        producto={editando}
      />
      <ConfirmarEliminacion
        open={!!aEliminar}
        onOpenChange={(o) => !o && setAEliminar(null)}
        titulo="¿Eliminar producto?"
        descripcion={
          <>
            Se va a eliminar <strong>{aEliminar?.nombre}</strong> y su foto.
            Esta acción no se puede deshacer.
          </>
        }
        onConfirmar={confirmarEliminar}
      />
    </div>
  )
}
