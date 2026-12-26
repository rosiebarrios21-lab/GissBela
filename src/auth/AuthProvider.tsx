import * as React from "react"
import type { Session } from "@supabase/supabase-js"
import { useQuery, useQueryClient } from "@tanstack/react-query"

import { supabase } from "@/lib/supabase"

type EstadoAuth = {
  /** true mientras se recupera la sesion guardada o se verifica si es admin */
  cargando: boolean
  session: Session | null
  /** null si no hay sesion */
  esAdmin: boolean | null
  cerrarSesion: () => Promise<void>
}

const AuthContext = React.createContext<EstadoAuth | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = React.useState<Session | null>(null)
  const [cargandoSesion, setCargandoSesion] = React.useState(true)

  React.useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setCargandoSesion(false)
    })

    // No llamar a Supabase dentro de este callback: solo actualizar estado.
    const { data } = supabase.auth.onAuthStateChange((evento, nuevaSession) => {
      setSession(nuevaSession)
      if (evento === "SIGNED_OUT") queryClient.clear()
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  const userId = session?.user.id
  const adminQuery = useQuery({
    queryKey: ["es-admin", userId],
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      // RLS solo deja ver la propia fila: si existe, es admin.
      const { data, error } = await supabase
        .from("administradores")
        .select("user_id")
        .eq("user_id", userId!)
        .maybeSingle()
      if (error) throw error
      return data !== null
    },
  })

  const cerrarSesion = React.useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const valor: EstadoAuth = {
    cargando: cargandoSesion || (!!userId && adminQuery.isPending),
    session,
    esAdmin: userId ? (adminQuery.data ?? false) : null,
    cerrarSesion,
  }

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider")
  return ctx
}
