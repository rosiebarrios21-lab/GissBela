import * as React from "react"
import { WifiOffIcon } from "lucide-react"
import { toast } from "sonner"
import { useRegisterSW } from "virtual:pwa-register/react"

const UNA_HORA = 60 * 60 * 1000

function suscribirConexion(cb: () => void) {
  window.addEventListener("online", cb)
  window.addEventListener("offline", cb)
  return () => {
    window.removeEventListener("online", cb)
    window.removeEventListener("offline", cb)
  }
}

export function useEnLinea() {
  return React.useSyncExternalStore(
    suscribirConexion,
    () => navigator.onLine,
    () => true
  )
}

/**
 * Registra el service worker y muestra:
 * - un aviso cuando hay una versión nueva (el usuario elige cuándo actualizar),
 * - una franja cuando el dispositivo se queda sin conexión.
 */
export function AvisosPwa() {
  const {
    needRefresh: [hayVersionNueva, setHayVersionNueva],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      // Las apps instaladas pueden quedar abiertas días: buscar versiones nuevas cada hora.
      if (registro) setInterval(() => void registro.update(), UNA_HORA)
    },
  })

  React.useEffect(() => {
    if (!hayVersionNueva) return
    const id = toast("Hay una versión nueva de la app", {
      description: "Actualizá para usar los últimos cambios.",
      duration: Infinity,
      action: {
        label: "Actualizar",
        onClick: () => void updateServiceWorker(true),
      },
      cancel: { label: "Después", onClick: () => setHayVersionNueva(false) },
    })
    return () => {
      toast.dismiss(id)
    }
  }, [hayVersionNueva, setHayVersionNueva, updateServiceWorker])

  const enLinea = useEnLinea()
  if (enLinea) return null

  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-50 flex items-center justify-center gap-2 bg-foreground px-4 py-2 text-center text-sm text-background md:bottom-0"
    >
      <WifiOffIcon className="size-4" />
      Sin conexión. Los cambios no se van a poder guardar hasta que vuelva.
    </div>
  )
}
