import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
  ChartColumnIcon,
  Table2Icon,
  TrendingDownIcon,
  TrendingUpIcon,
} from "lucide-react"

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
  top: Top[]
}
type Dia = { dia: string; ventas: number; vendido: number; ganancia: number }
type Reporte = {
  hoy: string
  periodos: Record<Periodo, Resumen>
  dias: Dia[]
}

const PERIODOS = ["hoy", "semana", "mes", "total"] as const
type Periodo = (typeof PERIODOS)[number]
const nombres: Record<Periodo, string> = {
  hoy: "Hoy",
  semana: "Últimos 7 días",
  mes: "Este mes",
  total: "Total",
}

function useReporte() {
  return useQuery({
    queryKey: ["reporte-ventas"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("reporte_ventas")
      if (error) throw error
      return data as unknown as Reporte
    },
    refetchOnWindowFocus: true,
  })
}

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
  const { data, isPending, isError, error, refetch } = useReporte()
  const [periodo, setPeriodo] = React.useState<Periodo>("hoy")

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
      {/* Los cuatro periodos de un vistazo; tocar uno muestra su detalle */}
      <div
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        role="radiogroup"
        aria-label="Período del reporte"
      >
        {PERIODOS.map((p) => {
          const r = data?.periodos[p]
          const activo = periodo === p
          return (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => setPeriodo(p)}
              className={cn(
                "flex flex-col gap-1 rounded-xl border bg-card p-3 text-left transition-colors outline-none hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50",
                activo && "border-primary ring-1 ring-primary"
              )}
            >
              <span className="flex flex-col">
                <span
                  className={cn(
                    "text-sm font-semibold",
                    activo && "text-primary"
                  )}
                >
                  {nombres[p]}
                </span>
                <span className="truncate text-[0.7rem] text-muted-foreground first-letter:uppercase">
                  {subtitulo(p) || " "}
                </span>
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                Vendido
              </span>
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
        })}
      </div>

      {isPending || !data ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <Detalle titulo={nombres[periodo]} r={data.periodos[periodo]} />
      )}

      {data && <GraficoDias dias={data.dias} />}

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

function GraficoDias({ dias }: { dias: Dia[] }) {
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
            Últimos 30 días · {formatoGs(total)}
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
