import { Navigate, Outlet, useLocation } from "react-router"
import { ShieldAlertIcon } from "lucide-react"

import { useAuth } from "@/auth/AuthProvider"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"

export function PantallaCargando() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <Spinner className="size-6" />
      <span className="sr-only">Cargando</span>
    </div>
  )
}

function NoAutorizado() {
  const { session, cerrarSesion } = useAuth()
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ShieldAlertIcon />
          </EmptyMedia>
          <EmptyTitle>Tu cuenta no tiene acceso</EmptyTitle>
          <EmptyDescription>
            Iniciaste sesión como {session?.user.email}, pero esta cuenta no
            está habilitada como administrador. Pedile a un administrador que te
            habilite.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={cerrarSesion}>
            Cerrar sesión
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  )
}

export function RutaProtegida() {
  const { cargando, session, esAdmin } = useAuth()
  const location = useLocation()

  if (cargando) return <PantallaCargando />
  if (!session)
    return <Navigate to="/login" replace state={{ desde: location }} />
  if (!esAdmin) return <NoAutorizado />
  return <Outlet />
}
