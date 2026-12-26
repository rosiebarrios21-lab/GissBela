import * as React from "react"

import type { ProductoCatalogo } from "@/features/catalogo/api"
import { formatoMiles } from "@/lib/formato"

/** Lo que guarda el carrito: los precios se toman siempre del catalogo actual. */
type ItemGuardado = {
  productoId: number
  tono: string | null
  cantidad: number
}

export type ItemPedido = {
  clave: string
  producto: ProductoCatalogo
  tono: string | null
  cantidad: number
  subtotal: number
}

const CLAVE = "gissbela:pedido:v1"
const claveDe = (productoId: number, tono: string | null) =>
  `${productoId}:${tono ?? ""}`

function leer(): ItemGuardado[] {
  try {
    const crudo = JSON.parse(localStorage.getItem(CLAVE) ?? "[]")
    return Array.isArray(crudo)
      ? crudo.filter(
          (i): i is ItemGuardado =>
            typeof i?.productoId === "number" &&
            typeof i?.cantidad === "number" &&
            i.cantidad > 0
        )
      : []
  } catch {
    return []
  }
}

// Estado compartido entre todos los componentes del catalogo (y pestañas abiertas)
let estado: ItemGuardado[] = typeof window === "undefined" ? [] : leer()
const oyentes = new Set<() => void>()

function guardar(items: ItemGuardado[]) {
  estado = items
  try {
    localStorage.setItem(CLAVE, JSON.stringify(items))
  } catch {
    // Sin espacio o modo privado: sigue funcionando en memoria
  }
  oyentes.forEach((o) => o())
}

function suscribir(o: () => void) {
  oyentes.add(o)
  const alCambiarOtraPestana = (e: StorageEvent) => {
    if (e.key === CLAVE) {
      estado = leer()
      o()
    }
  }
  window.addEventListener("storage", alCambiarOtraPestana)
  return () => {
    oyentes.delete(o)
    window.removeEventListener("storage", alCambiarOtraPestana)
  }
}

/** Carrito de compra del catalogo: el cliente arma su pedido y lo manda por WhatsApp. */
export function usePedido(productos: ProductoCatalogo[] | undefined) {
  const guardados = React.useSyncExternalStore(
    suscribir,
    () => estado,
    () => estado
  )

  const items = React.useMemo<ItemPedido[]>(() => {
    if (!productos) return []
    const porId = new Map(productos.map((p) => [p.id, p]))
    return guardados.flatMap((g) => {
      const producto = porId.get(g.productoId)
      // Producto borrado o tono que ya no existe: se descarta
      if (!producto) return []
      if (g.tono && !producto.tonos.includes(g.tono)) return []
      return [
        {
          clave: claveDe(g.productoId, g.tono),
          producto,
          tono: g.tono,
          cantidad: g.cantidad,
          subtotal: g.cantidad * producto.precio_minorista,
        },
      ]
    })
  }, [guardados, productos])

  const acciones = React.useMemo(
    () => ({
      agregar(productoId: number, tono: string | null, cantidad = 1) {
        const clave = claveDe(productoId, tono)
        const existe = estado.find(
          (i) => claveDe(i.productoId, i.tono) === clave
        )
        guardar(
          existe
            ? estado.map((i) =>
                claveDe(i.productoId, i.tono) === clave
                  ? { ...i, cantidad: Math.min(99, i.cantidad + cantidad) }
                  : i
              )
            : [...estado, { productoId, tono, cantidad }]
        )
      },
      cantidad(clave: string, cantidad: number) {
        if (cantidad <= 0) {
          guardar(estado.filter((i) => claveDe(i.productoId, i.tono) !== clave))
          return
        }
        guardar(
          estado.map((i) =>
            claveDe(i.productoId, i.tono) === clave
              ? { ...i, cantidad: Math.min(99, cantidad) }
              : i
          )
        )
      },
      quitar(clave: string) {
        guardar(estado.filter((i) => claveDe(i.productoId, i.tono) !== clave))
      },
      vaciar() {
        guardar([])
      },
    }),
    []
  )

  return {
    items,
    unidades: items.reduce((s, i) => s + i.cantidad, 0),
    total: items.reduce((s, i) => s + i.subtotal, 0),
    ...acciones,
  }
}

/** Texto del mensaje de WhatsApp con el pedido completo. */
export function mensajePedido(
  items: ItemPedido[],
  total: number,
  nombre: string
) {
  const gs = (n: number) => `Gs. ${formatoMiles(n)}`
  const lineas = items.map(
    (i) =>
      `• ${i.cantidad} × ${i.producto.nombre}${i.tono ? ` (tono ${i.tono})` : ""} — ${gs(i.subtotal)}`
  )
  return [
    "¡Hola! Quiero hacer este pedido:",
    "",
    ...lineas,
    "",
    `*Total: ${gs(total)}*`,
    "(precios minoristas del catálogo)",
    ...(nombre.trim() ? ["", `Mi nombre: ${nombre.trim()}`] : []),
  ].join("\n")
}
