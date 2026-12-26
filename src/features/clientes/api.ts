import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { supabase, type Cliente } from "@/lib/supabase"

export type ClienteConConteo = Cliente & { cantidad_ventas: number }

export type DatosCliente = {
  nombre: string
  ruc_ci: string | null
  telefono: string | null
  email: string | null
  direccion: string | null
  notas: string | null
}

export const claveClientes = ["clientes"] as const

export function useClientes() {
  return useQuery({
    queryKey: claveClientes,
    queryFn: async (): Promise<ClienteConConteo[]> => {
      const { data, error } = await supabase
        .from("clientes")
        .select("*, ventas(count)")
        .order("nombre")
      if (error) throw error
      return data.map(({ ventas, ...c }) => ({
        ...c,
        cantidad_ventas: ventas[0]?.count ?? 0,
      }))
    },
  })
}

export function useGuardarCliente() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...datos }: DatosCliente & { id?: number }) => {
      const consulta = id
        ? supabase.from("clientes").update(datos).eq("id", id)
        : supabase.from("clientes").insert(datos)
      const { data, error } = await consulta.select().single()
      if (error) throw error
      return data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: claveClientes }),
  })
}

export function useEliminarCliente() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("clientes").delete().eq("id", id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: claveClientes })
      qc.invalidateQueries({ queryKey: ["ventas"] })
    },
  })
}
