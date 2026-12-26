import * as React from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { PlusIcon, ReceiptTextIcon, SearchIcon, XIcon } from "lucide-react"

import { useClientes } from "@/features/clientes/api"
import {
  metodosPago,
  periodos,
  TAMANO_PAGINA_VENTAS,
  useResumenVentas,
  useVentas,
  type Periodo,
  type VentaResumen,
} from "@/features/ventas/api"
import {
  formatoFechaCorta,
  formatoGs,
  formatoHora,
  formatoMiles,
  formatoNumeroVenta,
  mensajeDeError,
} from "@/lib/formato"
import type { MetodoPago } from "@/lib/supabase"
import { cn } from "@/lib/utils"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

const PERIODOS = Object.keys(periodos) as Periodo[]

function useDebounce<T>(valor: T, ms = 300) {
  const [v, setV] = React.useState(valor)
  React.useEffect(() => {
    const t = setTimeout(() => setV(valor), ms)
    return () => clearTimeout(t)
  }, [valor, ms])
  return v
}

function Estado({ v }: { v: VentaResumen }) {
  return v.estado === "anulada" ? (
    <Badge variant="destructive">Anulada</Badge>
  ) : null
}

export function VentasPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const periodo = (
    PERIODOS.includes(params.get("periodo") as Periodo)
      ? params.get("periodo")
      : "mes"
  ) as Periodo
  const clienteId = Number(params.get("cliente")) || null
  const incluirAnuladas = params.get("anuladas") === "1"
  const pagina = Math.max(1, Number(params.get("pagina")) || 1)

  const [texto, setTexto] = React.useState(params.get("q") ?? "")
  const busqueda = useDebounce(texto.trim())

  const cambiar = React.useCallback(
    (cambios: Record<string, string | null>) =>
      setParams(
        (prev) => {
          const sig = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(cambios)) {
            if (v === null || v === "") sig.delete(k)
            else sig.set(k, v)
          }
          if (!("pagina" in cambios)) sig.delete("pagina")
          return sig
        },
        { replace: true }
      ),
    [setParams]
  )

  React.useEffect(() => {
    if (busqueda !== (params.get("q") ?? "")) cambiar({ q: busqueda })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busqueda])

  const filtros = {
    periodo,
    busqueda: params.get("q") ?? "",
    clienteId,
    incluirAnuladas,
    pagina,
  }
  const { data, isPending, isFetching, error } = useVentas(filtros)
  const { data: resumen } = useResumenVentas(periodo, clienteId)
  const { data: clientes } = useClientes()
  const cliente = clienteId ? clientes?.find((c) => c.id === clienteId) : null

  const total = data?.total ?? 0
  const paginas = Math.max(1, Math.ceil(total / TAMANO_PAGINA_VENTAS))

  return (
    <div className="flex flex-col gap-4">
      {/* Resumen del periodo */}
      <div className="grid grid-cols-2 gap-3 md:max-w-md">
        <div className="rounded-xl border bg-card p-3">
          <div className="text-xs text-muted-foreground">
            Vendido · {periodos[periodo].toLowerCase()}
          </div>
          <div className="font-heading text-xl font-bold tabular-nums">
            {resumen ? (
              formatoGs(resumen.total)
            ) : (
              <Skeleton className="mt-1 h-6 w-24" />
            )}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3">
          <div className="text-xs text-muted-foreground">Ventas</div>
          <div className="font-heading text-xl font-bold tabular-nums">
            {resumen ? (
              formatoMiles(resumen.cantidad)
            ) : (
              <Skeleton className="mt-1 h-6 w-10" />
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          value={periodo}
          onValueChange={(v) =>
            v && cambiar({ periodo: v === "mes" ? null : v })
          }
          aria-label="Período"
          className="w-full *:flex-1 md:w-auto"
        >
          {PERIODOS.map((p) => (
            <ToggleGroupItem key={p} value={p}>
              {p === "7d" ? "7 días" : periodos[p]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <InputGroup className="md:w-64">
          <InputGroupInput
            type="search"
            enterKeyHint="search"
            placeholder="Buscar por cliente o N°..."
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Buscar venta"
          />
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
        </InputGroup>
        <Field orientation="horizontal" className="w-auto">
          <Checkbox
            id="ventas-anuladas"
            checked={incluirAnuladas}
            onCheckedChange={(v) =>
              cambiar({ anuladas: v === true ? "1" : null })
            }
          />
          <FieldLabel htmlFor="ventas-anuladas" className="font-normal">
            Mostrar anuladas
          </FieldLabel>
        </Field>
        {cliente && (
          <Badge variant="secondary" className="h-7 gap-1 pr-1">
            {cliente.nombre}
            <button
              type="button"
              aria-label="Quitar filtro de cliente"
              className="rounded-full p-0.5 hover:bg-foreground/10"
              onClick={() => cambiar({ cliente: null })}
            >
              <XIcon className="size-3" />
            </button>
          </Badge>
        )}
        <Button asChild className="ml-auto hidden md:inline-flex">
          <Link to="/ventas/nueva">
            <PlusIcon data-icon="inline-start" />
            Nueva venta
          </Link>
        </Button>
      </div>

      <Button
        asChild
        size="icon-lg"
        aria-label="Nueva venta"
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-full shadow-lg md:hidden"
      >
        <Link to="/ventas/nueva">
          <PlusIcon className="size-6" />
        </Link>
      </Button>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar las ventas</AlertTitle>
          <AlertDescription>{mensajeDeError(error)}</AlertDescription>
        </Alert>
      ) : isPending ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-16 w-full rounded-xl md:h-10 md:rounded-lg"
            />
          ))}
        </div>
      ) : total === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ReceiptTextIcon />
            </EmptyMedia>
            <EmptyTitle>
              {filtros.busqueda || clienteId
                ? "Ninguna venta coincide"
                : "No hay ventas en este período"}
            </EmptyTitle>
            <EmptyDescription>
              Al finalizar una venta se descuenta el stock y se genera el
              comprobante para compartir.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link to="/ventas/nueva">
                <PlusIcon data-icon="inline-start" />
                Nueva venta
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          {/* Celular */}
          <ul
            className="flex flex-col gap-2 transition-opacity aria-busy:opacity-60 md:hidden"
            aria-busy={isFetching}
          >
            {data.ventas.map((v) => (
              <li key={v.id}>
                <Link
                  to={`/ventas/${v.id}`}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border bg-card p-3 active:bg-muted/60",
                    v.estado === "anulada" && "opacity-60"
                  )}
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-2 truncate font-medium">
                      {v.cliente_nombre ?? "Sin nombre"}
                      <Estado v={v} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      N° {formatoNumeroVenta(v.id)} ·{" "}
                      {formatoFechaCorta(v.creado_en)}{" "}
                      {formatoHora(v.creado_en)}
                      {" · "}
                      {v.cantidad_items}{" "}
                      {v.cantidad_items === 1 ? "producto" : "productos"}
                    </span>
                  </div>
                  <span
                    className={cn(
                      "font-semibold whitespace-nowrap tabular-nums",
                      v.estado === "anulada" && "line-through"
                    )}
                  >
                    {formatoGs(v.total)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          {/* Escritorio */}
          <div
            className="hidden rounded-lg border transition-opacity aria-busy:opacity-60 md:block"
            aria-busy={isFetching}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>N°</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead className="text-right">Productos</TableHead>
                  <TableHead>Pago</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.ventas.map((v) => (
                  <TableRow
                    key={v.id}
                    className={cn(
                      "cursor-pointer",
                      v.estado === "anulada" && "opacity-60"
                    )}
                    onClick={() => navigate(`/ventas/${v.id}`)}
                  >
                    <TableCell className="tabular-nums">
                      <Link
                        to={`/ventas/${v.id}`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {formatoNumeroVenta(v.id)}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {formatoFechaCorta(v.creado_en)}{" "}
                      {formatoHora(v.creado_en)}
                    </TableCell>
                    <TableCell className="max-w-64">
                      <span className="flex items-center gap-2">
                        <span className="truncate">
                          {v.cliente_nombre ?? "Sin nombre"}
                        </span>
                        <Estado v={v} />
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {v.cantidad_items}
                    </TableCell>
                    <TableCell>
                      {metodosPago[v.metodo_pago as MetodoPago] ??
                        v.metodo_pago}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-semibold tabular-nums",
                        v.estado === "anulada" && "line-through"
                      )}
                    >
                      {formatoGs(v.total)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {paginas > 1 && (
            <div className="flex items-center justify-center gap-3 text-sm">
              <Button
                variant="outline"
                disabled={pagina <= 1}
                onClick={() => cambiar({ pagina: String(pagina - 1) })}
              >
                Anterior
              </Button>
              <span className="text-muted-foreground">
                Página {pagina} de {paginas}
              </span>
              <Button
                variant="outline"
                disabled={pagina >= paginas}
                onClick={() => cambiar({ pagina: String(pagina + 1) })}
              >
                Siguiente
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
