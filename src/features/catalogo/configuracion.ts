import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { supabaseCatalogo } from "@/features/catalogo/api"
import { supabase } from "@/lib/supabase"

export type ConfiguracionCatalogo = {
  whatsapp: string
  instagram: string
  direccion: string
  lema: string
}

const vacia: ConfiguracionCatalogo = {
  whatsapp: "",
  instagram: "",
  direccion: "",
  lema: "",
}

const clave = ["configuracion"]

/** Datos publicos del negocio (catalogo y comprobante). Se leen sin sesion. */
export function useConfiguracion() {
  return useQuery({
    queryKey: clave,
    queryFn: async (): Promise<ConfiguracionCatalogo> => {
      const { data, error } = await supabaseCatalogo
        .from("configuracion")
        .select("whatsapp, instagram, direccion, lema")
        .maybeSingle()
      if (error) throw error
      return {
        whatsapp: data?.whatsapp ?? "",
        instagram: data?.instagram ?? "",
        direccion: data?.direccion ?? "",
        lema: data?.lema ?? "",
      }
    },
    staleTime: 5 * 60 * 1000,
  })
}

/** La configuracion ya cargada, o valores vacios mientras tanto. */
export function useConfiguracionActual() {
  return useConfiguracion().data ?? vacia
}

export function useGuardarConfiguracion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (c: ConfiguracionCatalogo) => {
      const limpio = (t: string) => t.trim() || null
      const { error } = await supabase
        .from("configuracion")
        .update({
          whatsapp: limpio(c.whatsapp),
          instagram: limpio(c.instagram.replace(/^@+/, "")),
          direccion: limpio(c.direccion),
          lema: limpio(c.lema),
        })
        .eq("id", true)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: clave }),
  })
}

/** "@gissbela" o "gissbela" -> "gissbela" */
export const usuarioInstagram = (t: string) => t.trim().replace(/^@+/, "")
