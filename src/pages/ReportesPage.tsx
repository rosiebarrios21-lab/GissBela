import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
  CalendarRangeIcon,
  ChartColumnIcon,
  Table2Icon,
  TrendingDownIcon,
  TrendingUpIcon,
} from "lucide-react"

import {
  CampoFechas,
  CampoFiltro,
  PanelFiltros,
} from "@/components/PanelFiltros"
import { useMarcas } from "@/features/marcas/api"
import { categorias } from "@/features/productos/categorias"
import { metodosPago, metodosPagoDisponibles } from "@/features/ventas/api"
import { supabase } from "@/lib/supabase"
import { formatoGs, formatoMiles, mensajeDeError } from "@/lib/formato"
import { cn } from "@/lib/utils"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

// ---------------------------------------------------------------------------
// Datos (funcion public.reporte_ventas en la base)

type Top = {
  nombre: string
  unidades: number
  vendido: number
  ganancia: number
}
type Resumen = {
  ventas: number
  unidades: number
  vendido: number
  costo: number
  ganancia: number
  envios: number
  /** Parte que viene de ventas anteriores a la app (ya sumada arriba) */
  anteriores: { ventas: number; vendido: number; ganancia: number }
  top: Top[]
}
/** Totales registrados antes de usar la app (tabla ventas_anteriores) */
type Anterior = {
  descripcion: string
  ventas: number
  vendido: number
  ganancia: number
}
type Dia = { dia: string; ventas: number; vendido: number; ganancia: number }
type Reporte = {
  hoy: string
  por_producto: boolean
  periodos: Record<Periodo, Resumen> & { rango?: Resumen }
  dias: Dia[]
  anteriores: Anterior[]
}

const PERIODOS = ["hoy", "semana", "mes", "total"] as const
type Periodo = (typeof PERIODOS)[number]
const nombres: Record<Periodo | "rango", string> = {
  hoy: "Hoy",
  semana: "Últimos 7 días",
  mes: "Este mes",
  total: "Total",
  rango: "Fechas elegidas",
}

type Filtros = {
  desde: string
  hasta: string
  pago: string
  precio: string
  entrega: string
  marca: string
  categoria: string
}
const SIN_FILTROS: Filtros = {
  desde: "",
  hasta: "",
  pago: "todos",
  precio: "todos",
  entrega: "todos",
  marca: "todos",
  categoria: "todos",
}
const valor = (v: string) => (v && v !== "todos" ? v : undefined)

function useReporte(f: Filtros) {
  return useQuery({
    // La clave empieza igual para que registrar/anular una venta la refresque
    queryKey: ["reporte-ventas", f],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("reporte_ventas", {
        p_desde: valor(f.desde),
        p_hasta: valor(f.hasta),
        p_metodo_pago: valor(f.pago),
        p_tipo_precio: valor(f.precio),
        p_entrega: valor(f.entrega),
        p_marca_id: valor(f.marca) ? Number(f.marca) : undefined,
        p_categoria: valor(f.categoria),
      })
      if (error) throw error
      return data as unknown as Reporte
    },
    placeholderData: (anterior) => anterior,
    refetchOnWindowFocus: true,
  })
}

const fechaCorta = (iso: string) => iso.split("-").reverse().join("/")

/** "2026-12-26" -> fecha local (sin correr por zona horaria). */
const fecha = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number)
  return new Date(a, m - 1, d)
}
const diaCorto = new Intl.DateTimeFormat("es-PY", {
  weekday: "short",
  day: "numeric",
  month: "short",
})
const nombreMes = new Intl.DateTimeFormat("es-PY", {
  month: "long",
  year: "numeric",
})

const margen = (r: Resumen) =>
  r.vendido > 0 ? Math.round((r.ganancia / r.vendido) * 100) : null

// ---------------------------------------------------------------------------

export function ReportesPage() {
  const [filtros, setFiltros] = React.useState<Filtros>(SIN_FILTROS)
  const [conFechas, setConFechas] = React.useState(false)
  const { data, isPending, isError, error, refetch, isFetching } =
    useReporte(filtros)
  const [elegido, setPeriodo] = React.useState<Periodo | "rango">("hoy")
  const { data: marcas } = useMarcas()
  const cambiar = (c: Partial<Filtros>) => setFiltros((f) => ({ ...f, ...c }))
  const hayRango = !!(filtros.desde || filtros.hasta)
  // Sin fechas elegidas no hay periodo "rango"
  const periodo = elegido === "rango" && !hayRango ? "hoy" : elegido
  const activos =
    Number(filtros.pago !== "todos") +
    Number(filtros.precio !== "todos") +
    Number(filtros.entrega !== "todos") +
    Number(filtros.marca !== "todos") +
    Number(filtros.categoria !== "todos")
  // Filtros que no se pueden aplicar a las ventas anteriores (son un total)
  const hayFiltrosDeVenta = activos > 0
  const textoRango = hayRango
    ? filtros.desde && filtros.hasta
      ? `${fechaCorta(filtros.desde)} – ${fechaCorta(filtros.hasta)}`
      : filtros.desde
        ? `desde el ${fechaCorta(filtros.desde)}`
        : `hasta el ${fechaCorta(filtros.hasta)}`
    : ""

  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar el reporte</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-2">
          {mensajeDeError(error)}
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Reintentar
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  const subtitulo = (p: Periodo) =>
    !data
      ? ""
      : p === "hoy"
        ? diaCorto.format(fecha(data.hoy))
        : p === "mes"
          ? nombreMes.format(fecha(data.hoy))
          : p === "semana"
            ? "incluye hoy"
            : "desde la primera venta"

  return (
    <div className="flex flex-col gap-5">
      {/* Filtros */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <PanelFiltros
            activos={activos}
            onLimpiar={() =>
              cambiar({
                pago: "todos",
                precio: "todos",
                entrega: "todos",
                marca: "todos",
                categoria: "todos",
              })
            }
          >
            <CampoFiltro
              id="rep-categoria"
              titulo="Categoría"
              valor={filtros.categoria}
              onCambio={(v) => cambiar({ categoria: v })}
              opciones={[
                { valor: "todos", etiqueta: "Todas" },
                ...categorias.map((c) => ({
                  valor: c.valor,
                  etiqueta: c.nombre,
                })),
                { valor: "ninguna", etiqueta: "Sin categoría" },
              ]}
            />
            <CampoFiltro
              id="rep-marca"
              titulo="Marca"
              valor={filtros.marca}
              onCambio={(v) => cambiar({ marca: v })}
              opciones={[
                { valor: "todos", etiqueta: "Todas" },
                ...(marcas ?? []).map((m) => ({
                  valor: String(m.id),
                  etiqueta: m.nombre,
                })),
              ]}
            />
            <CampoFiltro
              id="rep-pago"
              titulo="Método de pago"
              valor={filtros.pago}
              onCambio={(v) => cambiar({ pago: v })}
              opciones={[
                { valor: "todos", etiqueta: "Todos" },
                ...metodosPagoDisponibles.map((m) => ({
                  valor: m,
                  etiqueta: metodosPago[m],
                })),
              ]}
            />
            <CampoFiltro
              id="rep-precio"
              titulo="Tipo de precio"
              valor={filtros.precio}
              onCambio={(v) => cambiar({ precio: v })}
              opciones={[
                { valor: "todos", etiqueta: "Todos" },
                { valor: "minorista", etiqueta: "Minorista" },
                { valor: "mayorista", etiqueta: "Mayorista" },
              ]}
            />
            <CampoFiltro
              id="rep-entrega"
              titulo="Entrega"
              valor={filtros.entrega}
              onCambio={(v) => cambiar({ entrega: v })}
              opciones={[
                { valor: "todos", etiqueta: "Todas" },
                { valor: "envio", etiqueta: "Con envío" },
                { valor: "local", etiqueta: "Retira en el local" },
              ]}
            />
          </PanelFiltros>
          <Button
            variant={conFechas || hayRango ? "secondary" : "outline"}
            aria-pressed={conFechas || hayRango}
            onClick={() => {
              if (conFechas || hayRango) {
                setConFechas(false)
                cambiar({ desde: "", hasta: "" })
              } else setConFechas(true)
            }}
          >
            <CalendarRangeIcon data-icon="inline-start" />
            {hayRango ? "Quitar fechas" : "Elegir fechas"}
          </Button>
          {isFetching && !isPending && (
            <span className="text-xs text-muted-foreground">Actualizando…</span>
          )}
        </div>
        {(conFechas || hayRango) && (
          <div className="max-w-sm">
            <CampoFechas
              desde={filtros.desde}
              hasta={filtros.hasta}
              onCambio={(desde, hasta) => {
                cambiar({ desde, hasta })
                if (desde || hasta) setPeriodo("rango")
              }}
            />
          </div>
        )}
        {hayFiltrosDeVenta && (data?.anteriores.length ?? 0) > 0 && (
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            Con filtros de pago, precio, entrega, marca o categoría no se
            cuentan las ventas anteriores a la app (solo se tiene su total).
          </p>
        )}
        {data?.por_producto && (
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            Filtrado por {filtros.categoria !== "todos" ? "categoría" : "marca"}
            : se cuentan solo esos productos, con su parte del descuento de cada
            venta. El envío no se incluye.
          </p>
        )}
      </div>

      {/* Los cuatro periodos de un vistazo; tocar uno muestra su detalle */}
      <div
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        role="radiogroup"
        aria-label="Período del reporte"
      >
        {hayRango && (
          <TarjetaPeriodo
            className="col-span-2 lg:col-span-4"
            nombre={nombres.rango}
            subtitulo={textoRango}
            r={data?.periodos.rango}
            activo={periodo === "rango"}
            onElegir={() => setPeriodo("rango")}
          />
        )}
        {PERIODOS.map((p) => {
          const r = data?.periodos[p]
          return (
            <TarjetaPeriodo
              key={p}
              nombre={nombres[p]}
              subtitulo={subtitulo(p)}
              r={r}
              activo={periodo === p}
              onElegir={() => setPeriodo(p)}
            />
          )
        })}
      </div>

      {isPending || !data ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <Detalle
          titulo={
            periodo === "rango"
              ? `${nombres.rango} · ${textoRango}`
              : nombres[periodo]
          }
          r={data.periodos[periodo] ?? data.periodos.hoy}
        />
      )}

      {data && data.dias.length > 0 && (
        <GraficoDias
          dias={data.dias}
          titulo={
            hayRango
              ? `${fechaCorta(data.dias[0].dia)} – ${fechaCorta(data.dias[data.dias.length - 1].dia)}`
              : "Últimos 30 días"
          }
        />
      )}

      <p className="text-xs text-muted-foreground">
        <strong>Vendido</strong>: lo cobrado por productos, ya con descuentos
        (sin el envío). <strong>Ganancia</strong>: vendido menos el precio de
        compra de lo vendido. Las ventas anuladas no cuentan. Horario de
        Paraguay.
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------

function TarjetaPeriodo({
  nombre,
  subtitulo,
  r,
  activo,
  onElegir,
  className,
}: {
  nombre: string
  subtitulo: string
  r: Resumen | undefined
  activo: boolean
  onElegir: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activo}
      onClick={onElegir}
      className={cn(
        "flex flex-col gap-1 rounded-xl border bg-card p-3 text-left transition-colors outline-none hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50",
        activo && "border-primary ring-1 ring-primary",
        className
      )}
    >
      <span className="flex flex-col">
        <span className={cn("text-sm font-semibold", activo && "text-primary")}>
          {nombre}
        </span>
        <span className="truncate text-[0.7rem] text-muted-foreground first-letter:uppercase">
          {subtitulo || " "}
        </span>
      </span>
      <span className="mt-1 text-xs text-muted-foreground">Vendido</span>
      {r ? (
        <span className="font-heading text-xl leading-tight font-bold tabular-nums">
          {formatoGs(r.vendido)}
        </span>
      ) : (
        <Skeleton className="h-6 w-24" />
      )}
      {r ? (
        <Resultado valor={r.ganancia} chico />
      ) : (
        <Skeleton className="h-4 w-20" />
      )}
      <span className="text-xs text-muted-foreground">
        {r
          ? `${formatoMiles(r.ventas)} ${r.ventas === 1 ? "venta" : "ventas"}`
          : " "}
      </span>
    </button>
  )
}

/** Ganancia o perdida: color + icono + palabra (nunca solo color). */
function Resultado({ valor, chico }: { valor: number; chico?: boolean }) {
  const perdida = valor < 0
  const Icono = perdida ? TrendingDownIcon : TrendingUpIcon
  return (
    <span
      className={cn(
        "flex items-center gap-1 font-semibold tabular-nums",
        chico ? "text-xs" : "text-base",
        perdida ? "text-destructive" : "text-emerald-700 dark:text-emerald-400"
      )}
    >
      <Icono className={chico ? "size-3.5" : "size-4"} aria-hidden />
      {perdida ? "Pérdida" : "Ganancia"} {formatoGs(Math.abs(valor))}
    </span>
  )
}

function Dato({
  etiqueta,
  children,
  nota,
}: {
  etiqueta: string
  children: React.ReactNode
  nota?: string
}) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg bg-muted/50 p-3">
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className="font-heading text-lg leading-tight font-bold tabular-nums">
        {children}
      </dd>
      {nota && <dd className="text-[0.7rem] text-muted-foreground">{nota}</dd>}
    </div>
  )
}

function Detalle({ titulo, r }: { titulo: string; r: Resumen }) {
  const m = margen(r)
  const perdida = r.ganancia < 0
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-heading text-lg font-semibold">{titulo}</h2>
        {r.ventas > 0 && <Resultado valor={r.ganancia} />}
      </div>

      {r.ventas === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          No hay ventas en este período.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Dato etiqueta="Vendido">{formatoGs(r.vendido)}</Dato>
            <Dato etiqueta="Costo de lo vendido">{formatoGs(r.costo)}</Dato>
            <Dato
              etiqueta={perdida ? "Pérdida" : "Ganancia"}
              nota={m !== null ? `${m}% de lo vendido` : undefined}
            >
              <span
                className={
                  perdida
                    ? "text-destructive"
                    : "text-emerald-700 dark:text-emerald-400"
                }
              >
                {formatoGs(Math.abs(r.ganancia))}
              </span>
            </Dato>
            <Dato
              etiqueta="Ticket promedio"
              nota={`${formatoMiles(r.ventas)} ventas · ${formatoMiles(r.unidades)} unidades`}
            >
              {formatoGs(Math.round(r.vendido / r.ventas))}
            </Dato>
          </dl>

          {r.anteriores.ventas > 0 && (
            <p className="rounded-lg bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
              Incluye las ventas anteriores a la app:{" "}
              {formatoMiles(r.anteriores.ventas)} ventas,{" "}
              {formatoGs(r.anteriores.vendido)} vendido y{" "}
              {formatoGs(r.anteriores.ganancia)} de ganancia. Solo se suman al
              total: no aparecen en los otros períodos, en el gráfico ni en “Más
              vendidos”.
            </p>
          )}

          {r.envios > 0 && (
            <p className="text-xs text-muted-foreground">
              Además se cobraron {formatoGs(r.envios)} de envíos (no se suman a
              lo vendido ni a la ganancia).
            </p>
          )}

          {r.top.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Más vendidos
              </h3>
              <ol className="divide-y rounded-lg border">
                {r.top.map((t, i) => (
                  <li
                    key={t.nombre + i}
                    className="flex items-center gap-3 px-3 py-2 text-sm"
                  >
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 font-medium">
                        {t.nombre}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatoMiles(t.unidades)}{" "}
                        {t.unidades === 1 ? "unidad" : "unidades"} ·{" "}
                        {t.ganancia < 0 ? "pérdida" : "ganancia"}{" "}
                        {formatoGs(Math.abs(t.ganancia))}
                      </span>
                    </span>
                    <span className="font-semibold whitespace-nowrap tabular-nums">
                      {formatoGs(t.vendido)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Ventas por dia (ultimos 30): una sola serie, barras con tooltip y vista tabla

function GraficoDias({ dias, titulo }: { dias: Dia[]; titulo: string }) {
  const [tabla, setTabla] = React.useState(false)
  const [activo, setActivo] = React.useState<number | null>(null)
  const maximo = Math.max(1, ...dias.map((d) => d.vendido))
  const total = dias.reduce((s, d) => s + d.vendido, 0)
  const sel = activo !== null ? dias[activo] : null

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-semibold">
            Vendido por día
          </h2>
          <p className="text-xs text-muted-foreground">
            {titulo} · {formatoGs(total)}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setTabla((t) => !t)}
          aria-pressed={tabla}
        >
          {tabla ? (
            <ChartColumnIcon data-icon="inline-start" />
          ) : (
            <Table2Icon data-icon="inline-start" />
          )}
          {tabla ? "Gráfico" : "Tabla"}
        </Button>
      </div>

      {tabla ? (
        <div className="max-h-80 overflow-y-auto rounded-lg border">
          <table className="w-full text-sm whitespace-nowrap">
            <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Día</th>
                <th className="px-3 py-2 text-right font-medium">Ventas</th>
                <th className="px-3 py-2 text-right font-medium">Vendido</th>
                <th className="px-3 py-2 text-right font-medium">Ganancia</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {[...dias].reverse().map((d) => (
                <tr key={d.dia}>
                  <td className="px-3 py-1.5 capitalize">
                    {diaCorto.format(fecha(d.dia))}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {d.ventas}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {formatoGs(d.vendido)}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-1.5 text-right tabular-nums",
                      d.ganancia < 0 && "text-destructive"
                    )}
                  >
                    {d.ganancia < 0 ? "−" : ""}
                    {formatoGs(Math.abs(d.ganancia))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {/* Detalle del dia bajo el dedo / mouse */}
          <p className="h-5 text-xs" aria-live="polite">
            {sel ? (
              <>
                <span className="font-semibold capitalize">
                  {diaCorto.format(fecha(sel.dia))}
                </span>
                {" · "}
                {formatoGs(sel.vendido)} · {sel.ventas}{" "}
                {sel.ventas === 1 ? "venta" : "ventas"} ·{" "}
                <span
                  className={
                    sel.ganancia < 0
                      ? "text-destructive"
                      : "text-emerald-700 dark:text-emerald-400"
                  }
                >
                  {sel.ganancia < 0 ? "pérdida" : "ganancia"}{" "}
                  {formatoGs(Math.abs(sel.ganancia))}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">
                Tocá una barra para ver el día.
              </span>
            )}
          </p>
          <div className="relative h-40 border-b border-border">
            {/* Linea guia del maximo */}
            <div className="absolute inset-x-0 top-0 border-t border-dashed border-border" />
            <span className="absolute top-0.5 left-0 z-10 rounded bg-card/90 px-1 text-[0.65rem] text-muted-foreground tabular-nums">
              {formatoGs(maximo)}
            </span>
            <ul
              className="absolute inset-0 flex items-end"
              onMouseLeave={() => setActivo(null)}
            >
              {dias.map((d, i) => (
                <li key={d.dia} className="flex h-full flex-1 items-end">
                  {/* Zona de toque mas grande que la barra */}
                  <button
                    type="button"
                    aria-label={`${diaCorto.format(fecha(d.dia))}: ${formatoGs(d.vendido)}`}
                    onMouseEnter={() => setActivo(i)}
                    onFocus={() => setActivo(i)}
                    onClick={() => setActivo(i)}
                    className="flex h-full w-full items-end px-px outline-none"
                  >
                    <span
                      className={cn(
                        "block w-full rounded-t-[4px] transition-colors",
                        d.vendido > 0 ? "bg-primary" : "bg-transparent",
                        activo !== null && activo !== i && "bg-primary/45"
                      )}
                      style={{
                        height:
                          d.vendido > 0
                            ? `${Math.max(3, (d.vendido / maximo) * 100)}%`
                            : 0,
                      }}
                    />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex justify-between text-[0.65rem] text-muted-foreground capitalize">
            <span>{diaCorto.format(fecha(dias[0].dia))}</span>
            <span>{diaCorto.format(fecha(dias[dias.length - 1].dia))}</span>
          </div>
        </div>
      )}
    </section>
  )
}
