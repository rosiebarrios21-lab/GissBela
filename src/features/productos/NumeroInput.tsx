import * as React from "react"

import { formatoMiles, parsearEntero } from "@/lib/formato"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"

type Props = Omit<
  React.ComponentProps<typeof InputGroupInput>,
  "value" | "onChange" | "type"
> & {
  value: number | null
  onChange: (valor: number | null) => void
  /** Texto a la izquierda, por ejemplo "₲". */
  prefijo?: string
  /** Clases del contenedor (para fijar el ancho). */
  classNameGrupo?: string
}

/** Entero con separador de miles (150.000). Sin decimales ni negativos. */
export function NumeroInput({
  value,
  onChange,
  prefijo,
  classNameGrupo,
  ...props
}: Props) {
  return (
    <InputGroup className={classNameGrupo}>
      {prefijo && (
        <InputGroupAddon>
          <InputGroupText>{prefijo}</InputGroupText>
        </InputGroupAddon>
      )}
      <InputGroupInput
        {...props}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value === null ? "" : formatoMiles(value)}
        onChange={(e) => onChange(parsearEntero(e.target.value))}
      />
    </InputGroup>
  )
}
