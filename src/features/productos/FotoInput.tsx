import * as React from "react"
import { ImageIcon, ImageUpIcon, Loader2Icon, XIcon } from "lucide-react"

import type { CambioFoto } from "@/features/productos/api"
import {
  ErrorFoto,
  formatoPeso,
  optimizarFoto,
  TIPOS_FOTO,
} from "@/features/productos/optimizarFoto"
import { Button } from "@/components/ui/button"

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

  const [optimizando, setOptimizando] = React.useState(false)

  // Se optimiza al elegirla (hasta 4 MB -> 300 KB como maximo): la vista
  // previa ya es la foto que se va a guardar.
  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ""
    if (!f) return
    setOptimizando(true)
    try {
      const archivo = await optimizarFoto(f)
      onChange({
        tipo: "reemplazar",
        archivo,
        vistaPrevia: URL.createObjectURL(archivo),
      })
    } catch (error) {
      onError(
        error instanceof ErrorFoto
          ? error.message
          : "No se pudo procesar la foto. Probá con otra imagen."
      )
    } finally {
      setOptimizando(false)
    }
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
          accept={TIPOS_FOTO.join(",")}
          className="sr-only"
          onChange={elegir}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={optimizando}
          onClick={() => inputRef.current?.click()}
        >
          {optimizando ? (
            <Loader2Icon data-icon="inline-start" className="animate-spin" />
          ) : (
            <ImageUpIcon data-icon="inline-start" />
          )}
          {optimizando
            ? "Optimizando…"
            : mostrada
              ? "Cambiar foto"
              : "Subir foto"}
        </Button>
        {mostrada && !optimizando && (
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
        {value.tipo === "reemplazar" && (
          <p className="w-full text-xs text-muted-foreground">
            Optimizada: {formatoPeso(value.archivo.size)}
          </p>
        )}
      </div>
    </div>
  )
}
