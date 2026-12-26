import * as React from "react"
import { SlidersHorizontalIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/** Boton "Filtros" con contador y un panel con los campos (mismo diseño en todas las secciones). */
export function PanelFiltros({
  activos,
  onLimpiar,
  children,
  className,
}: {
  activos: number
  onLimpiar: () => void
  children: React.ReactNode
  className?: string
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className={className}>
          <SlidersHorizontalIcon data-icon="inline-start" />
          Filtros
          {activos > 0 && (
            <Badge className="ml-0.5 h-5 min-w-5 rounded-full px-1.5 tabular-nums">
              {activos}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={12}
        className="flex max-h-[min(70svh,34rem)] w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-4 overflow-y-auto"
      >
        <PopoverHeader className="flex-row items-center justify-between">
          <PopoverTitle>Filtros</PopoverTitle>
          <Button
            variant="ghost"
            size="sm"
            className="-my-1 h-7 text-muted-foreground"
            disabled={activos === 0}
            onClick={onLimpiar}
          >
            Limpiar
          </Button>
        </PopoverHeader>
        {children}
      </PopoverContent>
    </Popover>
  )
}

export type Opcion<T extends string> = { valor: T; etiqueta: string }

/** Campo de seleccion para el panel de filtros. */
export function CampoFiltro<T extends string>({
  id,
  titulo,
  valor,
  opciones,
  onCambio,
}: {
  id: string
  titulo: string
  valor: T
  opciones: readonly Opcion<T>[]
  onCambio: (valor: T) => void
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{titulo}</FieldLabel>
      <Select value={valor} onValueChange={(v) => onCambio(v as T)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {opciones.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.etiqueta}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

/** Desde / hasta (fechas locales "AAAA-MM-DD"). */
export function CampoFechas({
  desde,
  hasta,
  onCambio,
}: {
  desde: string
  hasta: string
  onCambio: (desde: string, hasta: string) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field>
        <FieldLabel htmlFor="filtro-desde">Desde</FieldLabel>
        <input
          id="filtro-desde"
          type="date"
          value={desde}
          max={hasta || undefined}
          onChange={(e) => onCambio(e.target.value, hasta)}
          className="h-9 w-full rounded-md border bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="filtro-hasta">Hasta</FieldLabel>
        <input
          id="filtro-hasta"
          type="date"
          value={hasta}
          min={desde || undefined}
          onChange={(e) => onCambio(desde, e.target.value)}
          className="h-9 w-full rounded-md border bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        />
      </Field>
    </div>
  )
}

/** "AAAA-MM-DD" valido o "". */
export const fechaValida = (v: string | null) =>
  v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : ""
