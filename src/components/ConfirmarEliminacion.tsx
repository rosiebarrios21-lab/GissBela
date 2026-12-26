import * as React from "react"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  titulo: string
  descripcion: React.ReactNode
  /** Debe lanzar un error si falla; el dialogo queda abierto. */
  onConfirmar: () => Promise<void>
  /** Texto del boton de confirmar (por defecto "Eliminar"). */
  textoConfirmar?: string
}

export function ConfirmarEliminacion({
  open,
  onOpenChange,
  titulo,
  descripcion,
  onConfirmar,
  textoConfirmar = "Eliminar",
}: Props) {
  const [eliminando, setEliminando] = React.useState(false)

  async function confirmar() {
    setEliminando(true)
    try {
      await onConfirmar()
      onOpenChange(false)
    } catch {
      // El llamador muestra el error.
    } finally {
      setEliminando(false)
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => !eliminando && onOpenChange(o)}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{descripcion}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={eliminando}>Cancelar</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={confirmar}
            disabled={eliminando}
          >
            {eliminando && <Spinner data-icon="inline-start" />}
            {textoConfirmar}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
