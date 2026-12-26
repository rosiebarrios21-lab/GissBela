import { createClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/database.types"

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !publishableKey) {
  throw new Error(
    "Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en el archivo .env"
  )
}

// Solo la clave publica llega al navegador. Los datos los protege RLS.
export const supabase = createClient<Database>(url, publishableKey)

export const BUCKET_FOTOS = "productos"

export function urlFoto(path: string | null | undefined) {
  if (!path) return null
  return supabase.storage.from(BUCKET_FOTOS).getPublicUrl(path).data.publicUrl
}

export type Tablas = Database["public"]["Tables"]
export type Marca = Tablas["marcas"]["Row"]
export type Producto = Tablas["productos"]["Row"]
export type Cliente = Tablas["clientes"]["Row"]
export type Venta = Tablas["ventas"]["Row"]
export type VentaItem = Tablas["venta_items"]["Row"]
export type TipoPrecio = "minorista" | "mayorista"
export type MetodoPago = "efectivo" | "transferencia" | "tarjeta" | "otro"
