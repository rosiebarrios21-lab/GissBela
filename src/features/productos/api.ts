import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"

import { BUCKET_FOTOS, supabase, type Producto } from "@/lib/supabase"
import { claveMarcas } from "@/features/marcas/api"

// ---------------------------------------------------------------------
// Listado: filtros, orden y paginacion
// ---------------------------------------------------------------------

export const TAMANOS_PAGINA = [20, 50, 100] as const
export const STOCK_BAJO = 5
export const MARGEN_BAJO_PCT = 30

export const columnasOrden = {
  nombre: { etiqueta: "Nombre", ascPorDefecto: true },
  marca: { etiqueta: "Marca", ascPorDefecto: true },
  precio_compra: { etiqueta: "Compra", ascPorDefecto: true },
  precio_minorista: { etiqueta: "Minorista", ascPorDefecto: true },
  precio_mayorista: { etiqueta: "Mayorista", ascPorDefecto: true },
  margen_minorista_pct: { etiqueta: "Margen", ascPorDefecto: false },
  stock: { etiqueta: "Stock", ascPorDefecto: true },
  creado_en: { etiqueta: "Fecha de carga", ascPorDefecto: false },
} as const

export type ColumnaOrden = keyof typeof columnasOrden
export const ORDEN_POR_DEFECTO: ColumnaOrden = "creado_en"

export type FiltroStock = "todos" | "con" | "sin" | "bajo"
export type FiltroFoto = "todos" | "con" | "sin"
export type FiltroMargen = "todos" | "perdida" | "bajo"
export type FiltroSiNo = "todos" | "con" | "sin"

export type FiltrosProductos = {
  busqueda: string
  marcas: number[]
  stock: FiltroStock
  foto: FiltroFoto
  margen: FiltroMargen
  /** Valor de categoria, "ninguna" (sin categoria) o "todos" */
  categoria: string
  descripcion: FiltroSiNo
  tonos: FiltroSiNo
  /** Rango de precio minorista */
  precioMin: number | null
  precioMax: number | null
  orden: ColumnaOrden
  asc: boolean
  pagina: number
  porPagina: number
}

export type TonoProducto = {
  id: number
  nombre: string
  stock: number
  orden: number
}

export type ProductoConMarca = Producto & {
  marca: { id: number; nombre: string } | null
  tonos: TonoProducto[]
}

/** Tono tal como se edita en el formulario (id ausente = tono nuevo). */
export type TonoEditado = { id?: number; nombre: string; stock: number }

/**
 * Prepara un texto para usarlo dentro de un filtro or() de PostgREST:
 * escapa los comodines de LIKE y lo envuelve entre comillas para que
 * comas o parentesis no rompan la consulta.
 */
function patronBusqueda(texto: string) {
  const like = texto.replace(/[\\%_]/g, (c) => `\\${c}`).replace(/\*/g, "")
  return `"*${like.replace(/[\\"]/g, (c) => `\\${c}`)}*"`
}

export function useProductos(f: FiltrosProductos) {
  return useQuery({
    queryKey: ["productos", f],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const desde = (f.pagina - 1) * f.porPagina

      let q = supabase
        .from("productos")
        .select(
          "*, marca:marcas(id, nombre), tonos:producto_tonos(id, nombre, stock, orden)",
          {
            count: "exact",
          }
        )
        .order("orden", { referencedTable: "producto_tonos" })

      // Condiciones "o" (se combinan entre si con "y")
      const grupos: string[] = []
      const texto = f.busqueda.trim()
      if (texto) {
        const p = patronBusqueda(texto)
        grupos.push(`nombre.ilike.${p},descripcion.ilike.${p}`)
      }
      if (f.margen === "perdida")
        grupos.push("margen_minorista.lt.0,margen_mayorista.lt.0")
      if (grupos.length === 1) q = q.or(grupos[0])
      if (grupos.length > 1)
        q = q.or(`and(${grupos.map((g) => `or(${g})`).join(",")})`)

      if (f.marcas.length) q = q.in("marca_id", f.marcas)

      if (f.stock === "con") q = q.gt("stock", 0)
      if (f.stock === "sin") q = q.eq("stock", 0)
      if (f.stock === "bajo") q = q.gt("stock", 0).lte("stock", STOCK_BAJO)

      if (f.foto === "con") q = q.not("foto_path", "is", null)
      if (f.foto === "sin") q = q.is("foto_path", null)

      if (f.margen === "bajo") q = q.lt("margen_minorista_pct", MARGEN_BAJO_PCT)

      if (f.categoria === "ninguna") q = q.is("categoria", null)
      else if (f.categoria !== "todos") q = q.eq("categoria", f.categoria)

      if (f.descripcion === "con")
        q = q.not("descripcion", "is", null).neq("descripcion", "")
      if (f.descripcion === "sin")
        q = q.or("descripcion.is.null,descripcion.eq.")

      // Filtro sobre la relacion embebida (alias "tonos")
      if (f.tonos === "con") q = q.not("tonos", "is", null)
      if (f.tonos === "sin") q = q.is("tonos", null)

      if (f.precioMin !== null) q = q.gte("precio_minorista", f.precioMin)
      if (f.precioMax !== null) q = q.lte("precio_minorista", f.precioMax)

      const columna = f.orden === "marca" ? "marca(nombre)" : f.orden
      q = q.order(columna, { ascending: f.asc, nullsFirst: false })
      if (f.orden !== "nombre") q = q.order("nombre")

      const { data, error, count } = await q
        .order("id", { ascending: false })
        .range(desde, desde + f.porPagina - 1)
      if (error) throw error
      return { productos: data as ProductoConMarca[], total: count ?? 0 }
    },
  })
}

// ---------------------------------------------------------------------
// Fotos
// ---------------------------------------------------------------------

const LADO_MAXIMO = 1200

/** Achica la imagen a 1200px como maximo y la convierte a WebP. */
async function prepararImagen(archivo: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(archivo)
    const escala = Math.min(
      1,
      LADO_MAXIMO / Math.max(bitmap.width, bitmap.height)
    )
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * escala)
    canvas.height = Math.round(bitmap.height * escala)
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((r) =>
      canvas.toBlob(r, "image/webp", 0.85)
    )
    if (blob && blob.type === "image/webp") return blob
  } catch {
    // Si el navegador no puede procesarla, se sube el original.
  }
  return archivo
}

async function subirFoto(archivo: File) {
  const blob = await prepararImagen(archivo)
  const extension =
    blob.type === "image/webp"
      ? "webp"
      : (archivo.name.split(".").pop() ?? "jpg")
  const path = `${crypto.randomUUID()}.${extension.toLowerCase()}`
  const { error } = await supabase.storage
    .from(BUCKET_FOTOS)
    .upload(path, blob, {
      contentType: blob.type,
      cacheControl: "31536000",
      upsert: false,
    })
  if (error) throw error
  return path
}

async function borrarFoto(path: string | null | undefined) {
  if (!path) return
  // Si falla, queda un archivo huerfano: no interrumpe la operacion principal.
  await supabase.storage.from(BUCKET_FOTOS).remove([path])
}

// ---------------------------------------------------------------------
// Mutaciones
// ---------------------------------------------------------------------

export type DatosProducto = {
  nombre: string
  descripcion: string | null
  marca_id: number
  precio_compra: number
  precio_minorista: number
  precio_mayorista: number
  stock: number
  categoria: string | null
}

export type CambioFoto =
  | { tipo: "mantener" }
  | { tipo: "quitar" }
  | { tipo: "reemplazar"; archivo: File; vistaPrevia: string }

export function useGuardarProducto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      datos,
      foto,
      fotoAnterior,
      tonos,
      tonosAnteriores = [],
    }: {
      id?: number
      datos: DatosProducto
      foto: CambioFoto
      fotoAnterior?: string | null
      tonos: TonoEditado[]
      tonosAnteriores?: TonoProducto[]
    }) => {
      let foto_path: string | null | undefined
      if (foto.tipo === "reemplazar") foto_path = await subirFoto(foto.archivo)
      if (foto.tipo === "quitar") foto_path = null

      // Con tonos, el stock lo calcula la base (suma de los tonos)
      const conTonos = tonos.length > 0
      const base = conTonos
        ? { ...datos, stock: tonos.reduce((s, t) => s + t.stock, 0) }
        : datos
      const fila = foto_path === undefined ? base : { ...base, foto_path }

      let productoId = id
      try {
        if (id) {
          // Primero los tonos: al quitarlos todos, el stock queda en el valor del formulario
          await sincronizarTonos(id, tonos, tonosAnteriores)
          const { error } = await supabase
            .from("productos")
            .update(conTonos ? { ...fila, stock: undefined } : fila)
            .eq("id", id)
            .select("id")
            .single()
          if (error) throw error
        } else {
          const { data, error } = await supabase
            .from("productos")
            .insert(fila)
            .select("id")
            .single()
          if (error) throw error
          productoId = data.id
          await sincronizarTonos(productoId, tonos, [])
        }
      } catch (error) {
        // No dejar la foto nueva suelta si no se pudo guardar el producto.
        if (foto.tipo === "reemplazar" && foto_path && !(productoId && !id))
          await borrarFoto(foto_path)
        throw error
      }
      if (foto.tipo !== "mantener" && fotoAnterior)
        await borrarFoto(fotoAnterior)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["productos"] })
      qc.invalidateQueries({ queryKey: claveMarcas })
    },
  })
}

/** Borra los tonos quitados, actualiza los editados y crea los nuevos (en ese orden). */
async function sincronizarTonos(
  productoId: number,
  tonos: TonoEditado[],
  anteriores: TonoProducto[]
) {
  const quedan = new Set(tonos.flatMap((t) => (t.id ? [t.id] : [])))
  const borrar = anteriores.filter((t) => !quedan.has(t.id)).map((t) => t.id)
  if (borrar.length) {
    const { error } = await supabase
      .from("producto_tonos")
      .delete()
      .in("id", borrar)
    if (error) throw error
  }
  for (const [orden, t] of tonos.entries()) {
    if (!t.id) continue
    const antes = anteriores.find((a) => a.id === t.id)
    if (
      antes &&
      antes.nombre === t.nombre &&
      antes.stock === t.stock &&
      antes.orden === orden
    )
      continue
    const { error } = await supabase
      .from("producto_tonos")
      .update({ nombre: t.nombre, stock: t.stock, orden })
      .eq("id", t.id)
    if (error) throw error
  }
  const nuevos = tonos.flatMap((t, orden) =>
    t.id
      ? []
      : [{ producto_id: productoId, nombre: t.nombre, stock: t.stock, orden }]
  )
  if (nuevos.length) {
    const { error } = await supabase.from("producto_tonos").insert(nuevos)
    if (error) throw error
  }
}

export function useEliminarProducto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (producto: Pick<Producto, "id" | "foto_path">) => {
      const { error } = await supabase
        .from("productos")
        .delete()
        .eq("id", producto.id)
      if (error) throw error
      await borrarFoto(producto.foto_path)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["productos"] })
      qc.invalidateQueries({ queryKey: claveMarcas })
    },
  })
}
