import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"

import { claveClientes } from "@/features/clientes/api"
import {
  supabase,
  type MetodoPago,
  type TipoPrecio,
  type Venta,
  type VentaItem,
} from "@/lib/supabase"

/** Etiquetas de todos los metodos (incluye "tarjeta" para mostrar ventas viejas). */
export const metodosPago: Record<MetodoPago, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
  otro: "Otro",
}

/** Metodos que se ofrecen al cargar una venta nueva. */
export const metodosPagoDisponibles: MetodoPago[] = [
  "efectivo",
  "transferencia",
  "otro",
]

export const TAMANO_PAGINA_VENTAS = 20

export type Periodo = "hoy" | "7d" | "mes" | "todo"

export const periodos: Record<Periodo, string> = {
  hoy: "Hoy",
  "7d": "Últimos 7 días",
  mes: "Este mes",
  todo: "Todo",
}

/** Inicio del periodo en hora local, como ISO. */
function desdePeriodo(p: Periodo): string | null {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  if (p === "hoy") return d.toISOString()
  if (p === "7d") {
    d.setDate(d.getDate() - 6)
    return d.toISOString()
  }
  if (p === "mes") {
    d.setDate(1)
    return d.toISOString()
  }
  return null
}

export type FiltrosVentas = {
  periodo: Periodo
  busqueda: string
  clienteId: number | null
  incluirAnuladas: boolean
  pagina: number
}

export type VentaResumen = Venta & { cantidad_items: number }

function escaparLike(t: string) {
  return t.replace(/[\\%_]/g, (c) => `\\${c}`)
}

export function useVentas(f: FiltrosVentas) {
  return useQuery({
    queryKey: ["ventas", "lista", f],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const desde = (f.pagina - 1) * TAMANO_PAGINA_VENTAS
      let q = supabase
        .from("ventas")
        .select("*, venta_items(count)", { count: "exact" })

      const inicio = desdePeriodo(f.periodo)
      if (inicio) q = q.gte("creado_en", inicio)
      if (f.clienteId) q = q.eq("cliente_id", f.clienteId)
      if (!f.incluirAnuladas) q = q.eq("estado", "finalizada")

      const texto = f.busqueda.trim()
      if (texto) {
        const numero = Number(texto.replace(/^0+/, ""))
        if (/^\d+$/.test(texto) && Number.isSafeInteger(numero)) {
          q = q.eq("id", numero)
        } else {
          q = q.ilike("cliente_nombre", `%${escaparLike(texto)}%`)
        }
      }

      const { data, error, count } = await q
        .order("creado_en", { ascending: false })
        .range(desde, desde + TAMANO_PAGINA_VENTAS - 1)
      if (error) throw error
      const ventas: VentaResumen[] = data.map(({ venta_items, ...v }) => ({
        ...v,
        cantidad_items: venta_items[0]?.count ?? 0,
      }))
      return { ventas, total: count ?? 0 }
    },
  })
}

/** Totales del periodo (solo ventas finalizadas). */
export function useResumenVentas(periodo: Periodo, clienteId: number | null) {
  return useQuery({
    queryKey: ["ventas", "resumen", periodo, clienteId],
    queryFn: async () => {
      let q = supabase.from("ventas").select("total").eq("estado", "finalizada")
      const inicio = desdePeriodo(periodo)
      if (inicio) q = q.gte("creado_en", inicio)
      if (clienteId) q = q.eq("cliente_id", clienteId)
      const { data, error } = await q
      if (error) throw error
      return {
        cantidad: data.length,
        total: data.reduce((s, v) => s + v.total, 0),
      }
    },
  })
}

export type VentaCompleta = Venta & {
  venta_items: VentaItem[]
  cliente: {
    telefono: string | null
    email: string | null
    direccion: string | null
  } | null
}

export function useVenta(id: number) {
  return useQuery({
    queryKey: ["ventas", "detalle", id],
    enabled: Number.isSafeInteger(id) && id > 0,
    queryFn: async (): Promise<VentaCompleta> => {
      const { data, error } = await supabase
        .from("ventas")
        .select(
          "*, venta_items(*), cliente:clientes(telefono, email, direccion)"
        )
        .eq("id", id)
        .order("id", { referencedTable: "venta_items" })
        .single()
      if (error) throw error
      return data
    },
  })
}

export type ItemNuevaVenta = {
  producto_id: number
  tono_id: number | null
  cantidad: number
  precio_unitario: number
}

export type NuevaVenta = {
  items: ItemNuevaVenta[]
  tipoPrecio: TipoPrecio
  metodoPago: MetodoPago
  clienteId: number | null
  clienteNombre: string | null
  clienteRucCi: string | null
  descuento: number
  notas: string | null
  conEnvio: boolean
  costoEnvio: number
  direccionEnvio: string | null
}

export function useRegistrarVenta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: NuevaVenta) => {
      const { data, error } = await supabase.rpc("registrar_venta", {
        p_items: v.items,
        p_tipo_precio: v.tipoPrecio,
        p_metodo_pago: v.metodoPago,
        p_cliente_id: v.clienteId ?? undefined,
        p_cliente_nombre: v.clienteNombre ?? undefined,
        p_cliente_ruc_ci: v.clienteRucCi ?? undefined,
        p_descuento: v.descuento,
        p_notas: v.notas ?? undefined,
        p_con_envio: v.conEnvio,
        p_costo_envio: v.conEnvio ? v.costoEnvio : 0,
        p_direccion_envio: v.conEnvio
          ? (v.direccionEnvio ?? undefined)
          : undefined,
      })
      if (error) throw error
      return data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ventas"] })
      qc.invalidateQueries({ queryKey: ["reporte-ventas"] })
      qc.invalidateQueries({ queryKey: ["productos"] }) // cambia el stock
      qc.invalidateQueries({ queryKey: claveClientes }) // cambia el conteo de ventas
    },
  })
}

export function useAnularVenta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.rpc("anular_venta", { p_venta_id: id })
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ventas"] })
      qc.invalidateQueries({ queryKey: ["reporte-ventas"] })
      qc.invalidateQueries({ queryKey: ["productos"] })
    },
  })
}
