import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { TableHead } from "@/components/ui/table"

type Props<C extends string> = {
  columna: C
  etiqueta: string
  ordenActual: C
  asc: boolean
  onOrdenar: (columna: C) => void
  alineacion?: "izquierda" | "derecha"
  className?: string
}

/** Encabezado de tabla que ordena al hacer click y muestra la dirección actual. */
export function EncabezadoOrdenable<C extends string>({
  columna,
  etiqueta,
  ordenActual,
  asc,
  onOrdenar,
  alineacion = "izquierda",
  className,
}: Props<C>) {
  const activo = ordenActual === columna
  const Icono = !activo ? ArrowUpDownIcon : asc ? ArrowUpIcon : ArrowDownIcon

  return (
    <TableHead
      aria-sort={activo ? (asc ? "ascending" : "descending") : "none"}
      className={cn(alineacion === "derecha" && "text-right", className)}
    >
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onOrdenar(columna)}
        className={cn(
          "-mx-2 font-medium",
          alineacion === "derecha" && "flex-row-reverse",
          !activo && "text-muted-foreground"
        )}
        title={`Ordenar por ${etiqueta.toLowerCase()}`}
      >
        {etiqueta}
        <Icono
          data-icon={alineacion === "derecha" ? "inline-start" : "inline-end"}
        />
      </Button>
    </TableHead>
  )
}
