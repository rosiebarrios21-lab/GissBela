import { useQuery } from "@tanstack/react-query"
import { createClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/database.types"

/**
 * Cliente SIN sesion: el catalogo siempre se consulta como visitante anonimo,
 * aunque un administrador lo abra en el mismo navegador. Asi ve exactamente
 * lo mismo que el cliente. La base solo deja leer estas columnas al rol anon.
 */
export const supabaseCatalogo = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: "gissbela-catalogo",
    },
  }
)

export type ProductoCatalogo = {
  id: number
  nombre: string
  descripcion: string | null
  marca: string | null
  foto_path: string | null
  precio_minorista: number
  precio_mayorista: number
  /** Nombres de los tonos, en orden (vacio = sin tonos) */
  tonos: string[]
  categoria: string | null
}

/** "Sin marca" es un comodin interno: en el catalogo no se muestra. */
function nombreMarca(nombre: string | null | undefined) {
  return !nombre || /^sin marca$/i.test(nombre.trim()) ? null : nombre
}

export function useCatalogo() {
  return useQuery({
    queryKey: ["catalogo"],
    queryFn: async (): Promise<ProductoCatalogo[]> => {
      const { data, error } = await supabaseCatalogo
        .from("productos")
        .select(
          "id, nombre, descripcion, foto_path, precio_minorista, precio_mayorista, categoria, marca:marcas(nombre), tonos:producto_tonos(nombre, orden)"
        )
        .order("nombre")
        .order("orden", { referencedTable: "producto_tonos" })
      if (error) throw error
      return data.map(({ marca, tonos, ...p }) => ({
        ...p,
        marca: nombreMarca(marca?.nombre),
        tonos: tonos.map((t) => t.nombre),
      }))
    },
    staleTime: 5 * 60 * 1000,
  })
}

/**
 * Enlace publico del catalogo (o de un producto puntual: /catalogo/<id>).
 * Cada producto tiene su propia pagina con la vista previa al compartir
 * (foto, nombre y precio): ver netlify/edge-functions/vista-previa.ts.
 */
export function enlaceCatalogo(productoId?: number) {
  const ruta = productoId ? `/catalogo/${productoId}` : "/catalogo"
  return new URL(ruta, window.location.origin).toString()
}
