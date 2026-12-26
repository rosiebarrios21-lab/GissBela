import * as React from "react"

import type { MetodoPago, TipoPrecio } from "@/lib/supabase"

export type ProductoParaVenta = {
  id: number
  nombre: string
  marca: string | null
  foto_path: string | null
  stock: number
  precio_minorista: number
  precio_mayorista: number
  /** Tonos del producto (vacio = sin tonos) */
  tonos?: TonoParaVenta[]
}

export type TonoParaVenta = { id: number; nombre: string; stock: number }

export type ItemCarrito = {
  producto: ProductoParaVenta
  /** Tono elegido (solo productos con tonos) */
  tono?: TonoParaVenta | null
  cantidad: number
  precio: number
  /** true si el precio se cambio a mano (no se pisa al cambiar minorista/mayorista) */
  precioEditado: boolean
}

export type ClienteCarrito = {
  /** Cliente guardado elegido; null = datos escritos a mano */
  id: number | null
  nombre: string
  rucCi: string
  /** Guardar los datos escritos como cliente nuevo al finalizar */
  guardar: boolean
}

export type Carrito = {
  items: ItemCarrito[]
  tipoPrecio: TipoPrecio
  conNombre: boolean
  cliente: ClienteCarrito
  descuento: number
  metodoPago: MetodoPago
  notas: string
  conEnvio: boolean
  costoEnvio: number
  direccionEnvio: string
}

const CLAVE = "gissbela:carrito:v1"

export const carritoVacio: Carrito = {
  items: [],
  tipoPrecio: "minorista",
  conNombre: false,
  cliente: { id: null, nombre: "", rucCi: "", guardar: false },
  descuento: 0,
  metodoPago: "efectivo",
  notas: "",
  conEnvio: false,
  costoEnvio: 0,
  direccionEnvio: "",
}

function leer(): Carrito {
  try {
    const crudo = localStorage.getItem(CLAVE)
    if (!crudo) return carritoVacio
    const c = JSON.parse(crudo) as Partial<Carrito>
    return {
      ...carritoVacio,
      ...c,
      cliente: { ...carritoVacio.cliente, ...c.cliente },
      // "Tarjeta" ya no se ofrece: un borrador viejo vuelve a efectivo.
      metodoPago:
        c.metodoPago === "tarjeta" ? "efectivo" : (c.metodoPago ?? "efectivo"),
    }
  } catch {
    return carritoVacio
  }
}

/** Identifica una linea del carrito: el mismo producto en otro tono es otra linea. */
export const claveItem = (i: Pick<ItemCarrito, "producto" | "tono">) =>
  `${i.producto.id}:${i.tono?.id ?? 0}`

const precioLista = (p: ProductoParaVenta, tipo: TipoPrecio) =>
  tipo === "mayorista" ? p.precio_mayorista : p.precio_minorista

/** Borrador de la venta en curso; se guarda en el dispositivo para no perderlo al salir. */
export function useCarrito() {
  const [carrito, setCarrito] = React.useState<Carrito>(leer)

  React.useEffect(() => {
    try {
      if (carrito === carritoVacio) localStorage.removeItem(CLAVE)
      else localStorage.setItem(CLAVE, JSON.stringify(carrito))
    } catch {
      // Sin espacio o modo privado: el carrito sigue funcionando en memoria.
    }
  }, [carrito])

  const acciones = React.useMemo(
    () => ({
      agregar(p: ProductoParaVenta, tono: TonoParaVenta | null = null) {
        setCarrito((c) => {
          const clave = claveItem({ producto: p, tono })
          const existe = c.items.find((i) => claveItem(i) === clave)
          if (existe) {
            return {
              ...c,
              items: c.items.map((i) =>
                claveItem(i) === clave ? { ...i, cantidad: i.cantidad + 1 } : i
              ),
            }
          }
          const item: ItemCarrito = {
            producto: p,
            tono,
            cantidad: 1,
            precio: precioLista(p, c.tipoPrecio),
            precioEditado: false,
          }
          return { ...c, items: [...c.items, item] }
        })
      },
      cantidad(clave: string, cantidad: number) {
        setCarrito((c) => ({
          ...c,
          items: c.items.map((i) =>
            claveItem(i) === clave
              ? {
                  ...i,
                  cantidad: Math.max(
                    1,
                    Math.min(9999, Math.trunc(cantidad) || 1)
                  ),
                }
              : i
          ),
        }))
      },
      precio(clave: string, precio: number | null) {
        setCarrito((c) => ({
          ...c,
          items: c.items.map((i) => {
            if (claveItem(i) !== clave) return i
            const lista = precioLista(i.producto, c.tipoPrecio)
            const nuevo = precio ?? 0
            return { ...i, precio: nuevo, precioEditado: nuevo !== lista }
          }),
        }))
      },
      restaurarPrecio(clave: string) {
        setCarrito((c) => ({
          ...c,
          items: c.items.map((i) =>
            claveItem(i) === clave
              ? {
                  ...i,
                  precio: precioLista(i.producto, c.tipoPrecio),
                  precioEditado: false,
                }
              : i
          ),
        }))
      },
      quitar(clave: string) {
        setCarrito((c) => ({
          ...c,
          items: c.items.filter((i) => claveItem(i) !== clave),
        }))
      },
      tipoPrecio(tipo: TipoPrecio) {
        setCarrito((c) => ({
          ...c,
          tipoPrecio: tipo,
          items: c.items.map((i) =>
            i.precioEditado
              ? i
              : { ...i, precio: precioLista(i.producto, tipo) }
          ),
        }))
      },
      conNombre(valor: boolean) {
        setCarrito((c) => ({ ...c, conNombre: valor }))
      },
      cliente(cambios: Partial<ClienteCarrito>) {
        setCarrito((c) => ({ ...c, cliente: { ...c.cliente, ...cambios } }))
      },
      descuento(valor: number | null) {
        setCarrito((c) => ({ ...c, descuento: valor ?? 0 }))
      },
      metodoPago(m: MetodoPago) {
        setCarrito((c) => ({ ...c, metodoPago: m }))
      },
      notas(n: string) {
        setCarrito((c) => ({ ...c, notas: n }))
      },
      envio(
        cambios: Partial<
          Pick<Carrito, "conEnvio" | "costoEnvio" | "direccionEnvio">
        >
      ) {
        setCarrito((c) => ({ ...c, ...cambios }))
      },
      vaciar() {
        setCarrito(carritoVacio)
      },
    }),
    []
  )

  const subtotal = carrito.items.reduce((s, i) => s + i.cantidad * i.precio, 0)
  const costoEnvio = carrito.conEnvio ? carrito.costoEnvio : 0
  const total = Math.max(0, subtotal - carrito.descuento) + costoEnvio
  const unidades = carrito.items.reduce((s, i) => s + i.cantidad, 0)

  return { carrito, ...acciones, subtotal, costoEnvio, total, unidades }
}
