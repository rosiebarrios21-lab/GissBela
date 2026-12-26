import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { supabase } from "@/lib/supabase"

export type MarcaConConteo = {
  id: number
  nombre: string
  actualizado_en: string
  cantidad_productos: number
}

export const claveMarcas = ["marcas"] as const

export function useMarcas() {
  return useQuery({
    queryKey: claveMarcas,
    queryFn: async (): Promise<MarcaConConteo[]> => {
      const { data, error } = await supabase
        .from("marcas")
        .select("id, nombre, actualizado_en, productos(count)")
        .order("nombre")
      if (error) throw error
      return data.map(({ productos, ...m }) => ({
        ...m,
        cantidad_productos: productos[0]?.count ?? 0,
      }))
    },
  })
}

export function useGuardarMarca() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, nombre }: { id?: number; nombre: string }) => {
      const consulta = id
        ? supabase.from("marcas").update({ nombre }).eq("id", id)
        : supabase.from("marcas").insert({ nombre })
      const { data, error } = await consulta.select("id, nombre").single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: claveMarcas })
      // El nombre de la marca se muestra en la lista de productos.
      qc.invalidateQueries({ queryKey: ["productos"] })
    },
  })
}

export function useEliminarMarca() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("marcas").delete().eq("id", id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: claveMarcas }),
  })
}
