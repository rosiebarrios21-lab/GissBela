import * as React from "react"
import { ImageIcon, ImageUpIcon, XIcon } from "lucide-react"

import type { CambioFoto } from "@/features/productos/api"
import { Button } from "@/components/ui/button"

const TIPOS = ["image/jpeg", "image/png", "image/webp"]
const MAXIMO_MB = 10

type Props = {
  id?: string
  /** URL de la foto guardada, si la hay. */
  urlActual: string | null
  value: CambioFoto
  onChange: (cambio: CambioFoto) => void
  onError: (mensaje: string) => void
}

export function FotoInput({ id, urlActual, value, onChange, onError }: Props) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const vistaPrevia = value.tipo === "reemplazar" ? value.vistaPrevia : null

  // Libera la URL temporal de la vista previa cuando cambia o se desmonta.
  React.useEffect(() => {
    return () => {
      if (vistaPrevia) URL.revokeObjectURL(vistaPrevia)
    }
  }, [vistaPrevia])

  const mostrada = value.tipo === "quitar" ? null : (vistaPrevia ?? urlActual)

  function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ""
    if (!f) return
    if (!TIPOS.includes(f.type))
      return onError("La foto tiene que ser JPG, PNG o WebP.")
    if (f.size > MAXIMO_MB * 1024 * 1024)
      return onError(`La foto no puede pesar más de ${MAXIMO_MB} MB.`)
    onChange({
      tipo: "reemplazar",
      archivo: f,
      vistaPrevia: URL.createObjectURL(f),
    })
  }

  return (
    <div className="flex items-center gap-4">
      <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted text-muted-foreground">
        {mostrada ? (
          <img
            src={mostrada}
            alt="Foto del producto"
            className="size-full object-cover"
          />
        ) : (
          <ImageIcon className="size-6" />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={TIPOS.join(",")}
          className="sr-only"
          onChange={elegir}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
        >
          <ImageUpIcon data-icon="inline-start" />
          {mostrada ? "Cambiar foto" : "Subir foto"}
        </Button>
        {mostrada && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              onChange(urlActual ? { tipo: "quitar" } : { tipo: "mantener" })
            }
          >
            <XIcon data-icon="inline-start" />
            Quitar
          </Button>
        )}
      </div>
    </div>
  )
}
