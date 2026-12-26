import * as React from "react"
import { useNavigate, useSearchParams } from "react-router"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  CheckIcon,
  MinusIcon,
  PackageIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  ShoppingCartIcon,
  StoreIcon,
  Trash2Icon,
  TruckIcon,
  UserRoundCheckIcon,
} from "lucide-react"

import { useClientes, useGuardarCliente } from "@/features/clientes/api"
import { NumeroInput } from "@/features/productos/NumeroInput"
import {
  metodosPago,
  metodosPagoDisponibles,
  useRegistrarVenta,
} from "@/features/ventas/api"
import {
  claveItem,
  useCarrito,
  type ItemCarrito,
  type ProductoParaVenta,
  type TonoParaVenta,
} from "@/features/ventas/useCarrito"
import { formatoGs, formatoMiles, mensajeDeError } from "@/lib/formato"
import {
  supabase,
  urlFoto,
  type MetodoPago,
  type TipoPrecio,
} from "@/lib/supabase"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

function useDebounce<T>(valor: T, ms = 250) {
  const [v, setV] = React.useState(valor)
  React.useEffect(() => {
    const t = setTimeout(() => setV(valor), ms)
    return () => clearTimeout(t)
  }, [valor, ms])
  return v
}

function normalizar(t: string) {
  return t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
}

function Miniatura({ path }: { path: string | null }) {
  return (
    <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground">
      {path ? (
        <img
          src={urlFoto(path)!}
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

// ---------------------------------------------------------------------------
// Buscador de productos
// ---------------------------------------------------------------------------

function BuscadorProductos({
  tipoPrecio,
  enCarrito,
  onAgregar,
}: {
  tipoPrecio: TipoPrecio
  /** Unidades en el carrito por linea (claveItem) */
  enCarrito: Map<string, number>
  onAgregar: (p: ProductoParaVenta, tono?: TonoParaVenta | null) => void
}) {
  const [texto, setTexto] = React.useState("")
  const q = useDebounce(texto.trim())

  const { data = [], isFetching } = useQuery({
    queryKey: ["productos", "buscar-venta", q],
    enabled: q.length > 0,
    queryFn: async (): Promise<ProductoParaVenta[]> => {
      const patron = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
      const { data, error } = await supabase
        .from("productos")
        .select(
          "id, nombre, foto_path, stock, precio_minorista, precio_mayorista, marca:marcas(nombre), tonos:producto_tonos(id, nombre, stock, orden)"
        )
        .ilike("nombre", patron)
        .order("nombre")
        .order("orden", { referencedTable: "producto_tonos" })
        .limit(15)
      if (error) throw error
      return data.map(({ marca, tonos, ...p }) => ({
        ...p,
        marca: marca?.nombre ?? null,
        tonos: tonos.map(({ id, nombre, stock }) => ({ id, nombre, stock })),
      }))
    },
  })

  return (
    <div className="flex flex-col gap-2">
      <InputGroup>
        <InputGroupInput
          type="search"
          enterKeyHint="search"
          placeholder="Buscar producto para agregar..."
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label="Buscar producto para agregar"
        />
        <InputGroupAddon>
          {isFetching ? <Spinner /> : <SearchIcon />}
        </InputGroupAddon>
      </InputGroup>

      {q && (
        <ul
          className="max-h-72 divide-y overflow-y-auto rounded-lg border"
          aria-label="Resultados"
        >
          {data.length === 0 && !isFetching ? (
            <li className="p-3 text-sm text-muted-foreground">
              Ningún producto coincide.
            </li>
          ) : (
            data.map((p) => {
              const precio =
                tipoPrecio === "mayorista"
                  ? p.precio_mayorista
                  : p.precio_minorista
              const tonos = p.tonos ?? []
              const info = (
                <>
                  <Miniatura path={p.foto_path} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {p.nombre}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {p.marca} · Stock {formatoMiles(p.stock)}
                      {tonos.length > 0 && ` · ${tonos.length} tonos`}
                    </span>
                  </span>
                  <span className="text-sm font-medium whitespace-nowrap tabular-nums">
                    {formatoGs(precio)}
                  </span>
                </>
              )
              if (tonos.length > 0) {
                // Con tonos: se agrega tocando el tono
                return (
                  <li key={p.id} className="flex flex-col gap-2 p-2">
                    <div className="flex items-center gap-3">{info}</div>
                    <div
                      className="flex flex-wrap gap-1.5 pl-13"
                      role="group"
                      aria-label={`Tonos de ${p.nombre}`}
                    >
                      {tonos.map((t) => {
                        const cant = enCarrito.get(
                          claveItem({ producto: p, tono: t })
                        )
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onAgregar(p, t)}
                            aria-label={`Agregar ${p.nombre}, tono ${t.nombre}`}
                            className={cn(
                              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors hover:bg-muted active:bg-muted",
                              cant &&
                                "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
                              t.stock === 0 && !cant && "text-muted-foreground"
                            )}
                          >
                            {cant ? (
                              <span className="font-semibold">{cant}×</span>
                            ) : (
                              <PlusIcon className="size-3" />
                            )}
                            {t.nombre}
                            <span className="opacity-70">({t.stock})</span>
                          </button>
                        )
                      })}
                    </div>
                  </li>
                )
              }
              const cantidad = enCarrito.get(claveItem({ producto: p }))
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onAgregar(p)}
                    className="flex w-full items-center gap-3 p-2 text-left transition-colors hover:bg-muted/60 active:bg-muted"
                  >
                    {info}
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-full border",
                        cantidad &&
                          "border-primary bg-primary text-primary-foreground"
                      )}
                      aria-hidden
                    >
                      {cantidad ? (
                        <span className="text-xs font-semibold">
                          {cantidad}
                        </span>
                      ) : (
                        <PlusIcon className="size-4" />
                      )}
                    </span>
                  </button>
                </li>
              )
            })
          )}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Item del carrito
// ---------------------------------------------------------------------------

function FilaItem({
  item,
  tipoPrecio,
  onCantidad,
  onPrecio,
  onRestaurar,
  onQuitar,
}: {
  item: ItemCarrito
  tipoPrecio: TipoPrecio
  onCantidad: (n: number) => void
  onPrecio: (n: number | null) => void
  onRestaurar: () => void
  onQuitar: () => void
}) {
  const { producto: p, tono, cantidad, precio, precioEditado } = item
  const stock = tono ? tono.stock : p.stock
  const faltaStock = cantidad > stock
  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex items-start gap-3">
        <Miniatura path={p.foto_path} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm leading-snug font-medium">{p.nombre}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {tono && <Badge variant="secondary">Tono {tono.nombre}</Badge>}
            {p.marca}
            {faltaStock && (
              <Badge
                variant="destructive"
                title="La venta se registra igual; el stock queda en 0"
              >
                Stock: {formatoMiles(stock)}
              </Badge>
            )}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Quitar ${p.nombre}`}
          onClick={onQuitar}
        >
          <Trash2Icon />
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-3">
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
            onClick={() => onCantidad(cantidad - 1)}
          >
            <MinusIcon />
          </Button>
          <Input
            aria-label={`Cantidad de ${p.nombre}`}
            inputMode="numeric"
            value={cantidad}
            onChange={(e) =>
              onCantidad(Number(e.target.value.replace(/\D/g, "")))
            }
            className="h-8 w-12 border-0 px-0 text-center tabular-nums shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Sumar uno"
            onClick={() => onCantidad(cantidad + 1)}
          >
            <PlusIcon />
          </Button>
        </div>
        <div className="flex min-w-36 flex-1 flex-col gap-1">
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            Precio unitario {precioEditado ? "(modificado)" : `(${tipoPrecio})`}
            {precioEditado && (
              <button
                type="button"
                onClick={onRestaurar}
                className="inline-flex items-center gap-0.5 text-primary underline-offset-2 hover:underline"
              >
                <RotateCcwIcon className="size-3" />
                lista
              </button>
            )}
          </span>
          <NumeroInput
            aria-label={`Precio unitario de ${p.nombre}`}
            prefijo="₲"
            value={precio}
            onChange={onPrecio}
          />
        </div>
        <div className="ml-auto text-right">
          <span className="block text-xs text-muted-foreground">Subtotal</span>
          <span className="font-semibold whitespace-nowrap tabular-nums">
            {formatoGs(cantidad * precio)}
          </span>
        </div>
      </div>
    </li>
  )
}

// ---------------------------------------------------------------------------
// Cliente
// ---------------------------------------------------------------------------

function SeccionCliente({
  carrito,
}: {
  carrito: ReturnType<typeof useCarrito>
}) {
  const { carrito: c } = carrito
  const { data: clientes = [] } = useClientes()
  const elegido = c.cliente.id
    ? clientes.find((x) => x.id === c.cliente.id)
    : null

  const sugerencias = React.useMemo(() => {
    if (c.cliente.id) return []
    const q = normalizar(`${c.cliente.nombre} ${c.cliente.rucCi}`.trim())
    if (q.length < 2) return []
    const partes = q.split(/\s+/)
    return clientes
      .filter((x) => {
        const texto = normalizar(
          `${x.nombre} ${x.ruc_ci ?? ""} ${x.telefono ?? ""}`
        )
        return partes.every((p) => texto.includes(p))
      })
      .slice(0, 5)
  }, [clientes, c.cliente])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Cliente</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          value={c.conNombre ? "con" : "sin"}
          onValueChange={(v) => v && carrito.conNombre(v === "con")}
          className="w-full *:flex-1"
          aria-label="Datos del cliente"
        >
          <ToggleGroupItem value="sin">Sin nombre</ToggleGroupItem>
          <ToggleGroupItem value="con">Con nombre</ToggleGroupItem>
        </ToggleGroup>

        {c.conNombre &&
          (c.cliente.id ? (
            <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
              <UserRoundCheckIcon className="size-5 shrink-0 text-primary" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">
                  {elegido?.nombre ?? c.cliente.nombre}
                </span>
                <span className="text-xs text-muted-foreground">
                  {(elegido?.ruc_ci ?? c.cliente.rucCi)
                    ? `RUC/CI ${elegido?.ruc_ci ?? c.cliente.rucCi}`
                    : "Sin RUC/CI"}{" "}
                  · Cliente guardado
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  carrito.cliente({ id: null, nombre: "", rucCi: "" })
                }
              >
                Cambiar
              </Button>
            </div>
          ) : (
            <FieldGroup className="gap-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                <Field>
                  <FieldLabel htmlFor="venta-cliente-nombre">
                    Nombre o razón social
                  </FieldLabel>
                  <Input
                    id="venta-cliente-nombre"
                    autoComplete="off"
                    placeholder="Escribí para buscar o cargar"
                    value={c.cliente.nombre}
                    onChange={(e) =>
                      carrito.cliente({ nombre: e.target.value })
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="venta-cliente-ruc">RUC o CI</FieldLabel>
                  <Input
                    id="venta-cliente-ruc"
                    autoComplete="off"
                    placeholder="Opcional"
                    value={c.cliente.rucCi}
                    onChange={(e) => carrito.cliente({ rucCi: e.target.value })}
                  />
                </Field>
              </div>
              {sugerencias.length > 0 && (
                <ul
                  className="divide-y rounded-lg border"
                  aria-label="Clientes guardados"
                >
                  {sugerencias.map((x) => (
                    <li key={x.id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 p-2.5 text-left text-sm hover:bg-muted/60"
                        onClick={() =>
                          carrito.cliente({
                            id: x.id,
                            nombre: x.nombre,
                            rucCi: x.ruc_ci ?? "",
                            guardar: false,
                          })
                        }
                      >
                        <span className="flex-1 truncate font-medium">
                          {x.nombre}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {x.ruc_ci ?? x.telefono ?? ""}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <Field orientation="horizontal">
                <Checkbox
                  id="venta-guardar-cliente"
                  checked={c.cliente.guardar}
                  onCheckedChange={(v) =>
                    carrito.cliente({ guardar: v === true })
                  }
                />
                <FieldLabel
                  htmlFor="venta-guardar-cliente"
                  className="font-normal"
                >
                  Guardar como cliente nuevo
                </FieldLabel>
              </Field>
            </FieldGroup>
          ))}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Pagina
// ---------------------------------------------------------------------------

export function NuevaVentaPage() {
  const carrito = useCarrito()
  const { carrito: c, subtotal, costoEnvio, total, unidades } = carrito
  const registrar = useRegistrarVenta()
  const guardarCliente = useGuardarCliente()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data: clientes } = useClientes()

  // "Nueva venta" desde la ficha de un cliente: ?cliente=ID
  const clienteParam = Number(params.get("cliente"))
  React.useEffect(() => {
    if (!clienteParam || !clientes) return
    const x = clientes.find((k) => k.id === clienteParam)
    if (x) {
      carrito.conNombre(true)
      carrito.cliente({
        id: x.id,
        nombre: x.nombre,
        rucCi: x.ruc_ci ?? "",
        guardar: false,
      })
    }
    setParams({}, { replace: true })
  }, [clienteParam, clientes, carrito, setParams])

  const enCarrito = React.useMemo(
    () => new Map(c.items.map((i) => [claveItem(i), i.cantidad])),
    [c.items]
  )

  const descuentoInvalido = c.descuento > subtotal
  const faltaNombre = c.conNombre && !c.cliente.id && !c.cliente.nombre.trim()
  const enviando = registrar.isPending || guardarCliente.isPending
  const puedeFinalizar =
    c.items.length > 0 && !descuentoInvalido && !faltaNombre && !enviando

  async function finalizar() {
    if (!puedeFinalizar) return
    try {
      let clienteId = c.conNombre ? c.cliente.id : null
      const nombre = c.cliente.nombre.trim()
      const ruc = c.cliente.rucCi.trim()

      if (c.conNombre && !clienteId && c.cliente.guardar) {
        try {
          const nuevo = await guardarCliente.mutateAsync({
            nombre,
            ruc_ci: ruc || null,
            telefono: null,
            email: null,
            direccion: null,
            notas: null,
          })
          clienteId = nuevo.id
        } catch (e) {
          if ((e as { code?: string }).code === "23505") {
            toast.error(
              "Ya hay un cliente con ese RUC o CI. Elegilo de la lista de sugerencias."
            )
            return
          }
          throw e
        }
      }

      const id = await registrar.mutateAsync({
        items: c.items.map((i) => ({
          producto_id: i.producto.id,
          tono_id: i.tono?.id ?? null,
          cantidad: i.cantidad,
          precio_unitario: i.precio,
        })),
        tipoPrecio: c.tipoPrecio,
        metodoPago: c.metodoPago,
        clienteId,
        clienteNombre: c.conNombre && !clienteId ? nombre : null,
        clienteRucCi: c.conNombre && !clienteId ? ruc || null : null,
        descuento: c.descuento,
        notas: c.notas.trim() || null,
        conEnvio: c.conEnvio,
        costoEnvio,
        direccionEnvio: c.direccionEnvio.trim() || null,
      })
      carrito.vaciar()
      toast.success("Venta registrada")
      navigate(`/ventas/${id}?nueva=1`, { replace: true })
    } catch (e) {
      toast.error(mensajeDeError(e))
    }
  }

  const resumen = (
    <dl className="flex flex-col gap-1.5 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">
          Subtotal ({unidades} {unidades === 1 ? "unidad" : "unidades"})
        </dt>
        <dd className="tabular-nums">{formatoGs(subtotal)}</dd>
      </div>
      {c.descuento > 0 && (
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Descuento</dt>
          <dd
            className={cn(
              "tabular-nums",
              descuentoInvalido && "text-destructive"
            )}
          >
            − {formatoGs(c.descuento)}
          </dd>
        </div>
      )}
      {c.conEnvio && (
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Envío</dt>
          <dd className="tabular-nums">
            {costoEnvio > 0 ? formatoGs(costoEnvio) : "Sin costo"}
          </dd>
        </div>
      )}
      <Separator className="my-1" />
      <div className="flex items-baseline justify-between">
        <dt className="font-medium">Total</dt>
        <dd className="font-heading text-2xl font-bold tabular-nums">
          {formatoGs(total)}
        </dd>
      </div>
    </dl>
  )

  return (
    <div className="grid gap-4 pb-28 md:pb-0 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        <SeccionCliente carrito={carrito} />

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>Productos</CardTitle>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              spacing={0}
              value={c.tipoPrecio}
              onValueChange={(v) => v && carrito.tipoPrecio(v as TipoPrecio)}
              aria-label="Tipo de precio"
            >
              <ToggleGroupItem value="minorista">Minorista</ToggleGroupItem>
              <ToggleGroupItem value="mayorista">Mayorista</ToggleGroupItem>
            </ToggleGroup>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <BuscadorProductos
              tipoPrecio={c.tipoPrecio}
              enCarrito={enCarrito}
              onAgregar={carrito.agregar}
            />
            {c.items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
                <ShoppingCartIcon className="size-8 opacity-50" />
                Buscá productos y tocá para agregarlos.
              </div>
            ) : (
              <ul className="divide-y">
                {c.items.map((i) => (
                  <FilaItem
                    key={claveItem(i)}
                    item={i}
                    tipoPrecio={c.tipoPrecio}
                    onCantidad={(n) => carrito.cantidad(claveItem(i), n)}
                    onPrecio={(n) => carrito.precio(claveItem(i), n)}
                    onRestaurar={() => carrito.restaurarPrecio(claveItem(i))}
                    onQuitar={() => carrito.quitar(claveItem(i))}
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Entrega</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup className="gap-4">
              <ToggleGroup
                type="single"
                variant="outline"
                spacing={1}
                value={c.conEnvio ? "envio" : "local"}
                onValueChange={(v) =>
                  v && carrito.envio({ conEnvio: v === "envio" })
                }
                aria-label="Forma de entrega"
                className="w-full"
              >
                <ToggleGroupItem value="local" className="flex-1">
                  <StoreIcon data-icon="inline-start" />
                  Retira en el local
                </ToggleGroupItem>
                <ToggleGroupItem value="envio" className="flex-1">
                  <TruckIcon data-icon="inline-start" />
                  Envío
                </ToggleGroupItem>
              </ToggleGroup>
              {c.conEnvio && (
                <>
                  <Field>
                    <FieldLabel htmlFor="venta-costo-envio">
                      Costo del envío
                    </FieldLabel>
                    <NumeroInput
                      id="venta-costo-envio"
                      prefijo="₲"
                      placeholder="0"
                      value={c.costoEnvio || null}
                      onChange={(v) => carrito.envio({ costoEnvio: v ?? 0 })}
                    />
                    <FieldDescription>
                      Se suma al total. Dejalo en 0 si el envío es gratis.
                    </FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="venta-direccion-envio">
                      Dirección de entrega
                    </FieldLabel>
                    <Input
                      id="venta-direccion-envio"
                      maxLength={300}
                      placeholder="Opcional (calle, barrio, ciudad)"
                      value={c.direccionEnvio}
                      onChange={(e) =>
                        carrito.envio({ direccionEnvio: e.target.value })
                      }
                    />
                  </Field>
                </>
              )}
            </FieldGroup>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pago</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup className="gap-4">
              <Field>
                <FieldTitle id="venta-metodo">Método de pago</FieldTitle>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  spacing={1}
                  value={c.metodoPago}
                  onValueChange={(v) =>
                    v && carrito.metodoPago(v as MetodoPago)
                  }
                  aria-labelledby="venta-metodo"
                  className="flex-wrap"
                >
                  {metodosPagoDisponibles.map((valor) => (
                    <ToggleGroupItem key={valor} value={valor}>
                      {metodosPago[valor]}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
              <Field data-invalid={descuentoInvalido || undefined}>
                <FieldLabel htmlFor="venta-descuento">
                  Descuento sobre los productos
                </FieldLabel>
                <NumeroInput
                  id="venta-descuento"
                  prefijo="₲"
                  placeholder="0"
                  value={c.descuento || null}
                  onChange={carrito.descuento}
                  aria-invalid={descuentoInvalido}
                />
                {descuentoInvalido && (
                  <p className="text-sm text-destructive">
                    El descuento supera el subtotal.
                  </p>
                )}
              </Field>
              <Field>
                <FieldLabel htmlFor="venta-notas">
                  Notas para el comprobante
                </FieldLabel>
                <Textarea
                  id="venta-notas"
                  rows={2}
                  maxLength={1000}
                  placeholder="Opcional (ej. seña, cambio de producto)"
                  value={c.notas}
                  onChange={(e) => carrito.notas(e.target.value)}
                />
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>

        {c.items.length > 0 && (
          <Button
            variant="ghost"
            className="self-start text-muted-foreground"
            onClick={carrito.vaciar}
          >
            <Trash2Icon data-icon="inline-start" />
            Vaciar venta
          </Button>
        )}
      </div>

      {/* Escritorio: resumen fijo a la derecha */}
      <Card className="sticky top-20 hidden lg:flex">
        <CardHeader>
          <CardTitle>Resumen</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {resumen}
          {faltaNombre && (
            <p className="text-sm text-destructive">
              Falta el nombre del cliente.
            </p>
          )}
          <Button size="lg" disabled={!puedeFinalizar} onClick={finalizar}>
            {enviando ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <CheckIcon data-icon="inline-start" />
            )}
            Finalizar venta
          </Button>
        </CardContent>
      </Card>

      {/* Celular y tablet: barra de total sobre la navegacion inferior */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t bg-background/95 p-3 backdrop-blur supports-backdrop-filter:bg-background/85 md:sticky md:inset-x-auto md:bottom-4 md:rounded-xl md:border md:shadow-lg lg:hidden">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs text-muted-foreground">
              {faltaNombre
                ? "Falta el nombre del cliente"
                : descuentoInvalido
                  ? "El descuento supera el subtotal"
                  : `${unidades} ${unidades === 1 ? "unidad" : "unidades"}`}
            </span>
            <span className="font-heading text-xl font-bold tabular-nums">
              {formatoGs(total)}
            </span>
          </div>
          <Button size="lg" disabled={!puedeFinalizar} onClick={finalizar}>
            {enviando ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <CheckIcon data-icon="inline-start" />
            )}
            Finalizar
          </Button>
        </div>
      </div>
    </div>
  )
}
