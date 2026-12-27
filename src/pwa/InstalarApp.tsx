import * as React from "react"
import { DownloadIcon, PlusSquareIcon, ShareIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * Instalar la app (PWA).
 * - Chrome, Edge y Android avisan con el evento `beforeinstallprompt` que se
 *   puede instalar: se guarda y el botón "Instalar app" abre la instalación.
 * - iPhone/iPad no tienen ese evento: el botón muestra cómo agregarla desde
 *   Compartir -> "Agregar a inicio".
 * - Ya instalada (abierta como app) o en un navegador sin soporte, no se
 *   muestra nada.
 */

type EventoInstalar = Event & {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

export type EstadoInstalacion =
  "instalada" | "disponible" | "ios" | "no-disponible"

const esStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const esIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  // iPadOS se presenta como Mac
  (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)

let evento: EventoInstalar | null = null
let instalada = esStandalone()
let ayudaIOS = false
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

// Se escucha desde que carga el módulo: el evento llega antes que React.
window.addEventListener("beforeinstallprompt", (e) => {
  // Sin la barrita automática de Chrome en Android: la app muestra su botón
  e.preventDefault()
  evento = e as EventoInstalar
  avisar()
})
window.addEventListener("appinstalled", () => {
  evento = null
  instalada = true
  avisar()
})

function suscribir(cb: () => void) {
  oyentes.add(cb)
  return () => {
    oyentes.delete(cb)
  }
}

function estadoActual(): EstadoInstalacion {
  if (instalada) return "instalada"
  if (evento) return "disponible"
  if (esIOS()) return "ios"
  return "no-disponible"
}

export function useInstalarApp() {
  const estado = React.useSyncExternalStore(suscribir, estadoActual)
  const instalar = React.useCallback(async () => {
    if (evento) {
      const e = evento
      // El evento sirve una sola vez: si cancela, Chrome lo vuelve a mandar más tarde
      evento = null
      avisar()
      await e.prompt()
      await e.userChoice
    } else if (esIOS()) {
      ayudaIOS = true
      avisar()
    }
  }, [])
  return {
    estado,
    /** Hay algo para ofrecer (instalar, o los pasos en iPhone) */
    visible: estado === "disponible" || estado === "ios",
    instalar,
  }
}

/** Botón "Instalar app": solo aparece si se puede instalar. */
export function BotonInstalar({
  className,
  variant = "outline",
  size = "sm",
}: Pick<
  React.ComponentProps<typeof Button>,
  "className" | "variant" | "size"
>) {
  const { visible, instalar } = useInstalarApp()
  if (!visible) return null
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      onClick={() => void instalar()}
    >
      <DownloadIcon data-icon="inline-start" />
      Instalar app
    </Button>
  )
}

/** Pasos para iPhone/iPad. Se monta una vez (main.tsx). */
export function AyudaInstalarIOS() {
  const abierto = React.useSyncExternalStore(suscribir, () => ayudaIOS)
  const cerrar = () => {
    ayudaIOS = false
    avisar()
  }
  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && cerrar()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Instalar GissBela</DialogTitle>
          <DialogDescription>
            En iPhone y iPad se instala desde Safari:
          </DialogDescription>
        </DialogHeader>
        <ol className="flex flex-col gap-3 text-sm">
          <li className="flex items-center gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted">
              <ShareIcon className="size-4" />
            </span>
            Tocá el botón <strong>Compartir</strong> (el cuadrado con la flecha
            hacia arriba).
          </li>
          <li className="flex items-center gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted">
              <PlusSquareIcon className="size-4" />
            </span>
            Elegí <strong>Agregar a inicio</strong> y después{" "}
            <strong>Agregar</strong>.
          </li>
        </ol>
        <p className="text-xs text-muted-foreground">
          Si no aparece la opción, abrí esta página en Safari.
        </p>
        <Button onClick={cerrar}>Entendido</Button>
      </DialogContent>
    </Dialog>
  )
}
