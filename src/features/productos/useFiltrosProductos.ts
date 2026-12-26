import * as React from "react"
import { useSearchParams } from "react-router"

import { valoresCategoria } from "@/features/productos/categorias"
import {
  ORDEN_POR_DEFECTO,
  TAMANOS_PAGINA,
  columnasOrden,
  type ColumnaOrden,
  type FiltroFoto,
  type FiltroMargen,
  type FiltroSiNo,
  type FiltroStock,
  type FiltrosProductos,
} from "@/features/productos/api"

function uno<T extends string>(
  valor: string | null,
  permitidos: readonly T[],
  porDefecto: T
): T {
  return permitidos.includes(valor as T) ? (valor as T) : porDefecto
}

function numero(valor: string | null) {
  if (valor === null || valor === "") return null
  const n = Number(valor)
  return Number.isSafeInteger(n) && n >= 0 ? n : null
}

/** Los filtros viven en la URL: se pueden compartir y sobreviven a recargar la página. */
export function useFiltrosProductos() {
  const [params, setParams] = useSearchParams()

  const orden = uno(
    params.get("orden"),
    Object.keys(columnasOrden) as ColumnaOrden[],
    ORDEN_POR_DEFECTO
  )
  const dir = params.get("dir")
  const filtros: FiltrosProductos = {
    busqueda: params.get("q") ?? "",
    marcas: (params.get("marcas") ?? params.get("marca") ?? "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isSafeInteger(n) && n > 0),
    stock: uno<FiltroStock>(
      params.get("stock"),
      ["todos", "con", "sin", "bajo"],
      "todos"
    ),
    foto: uno<FiltroFoto>(params.get("foto"), ["todos", "con", "sin"], "todos"),
    margen: uno<FiltroMargen>(
      params.get("margen"),
      ["todos", "perdida", "bajo"],
      "todos"
    ),
    categoria: uno<string>(
      params.get("categoria"),
      ["todos", "ninguna", ...valoresCategoria],
      "todos"
    ),
    descripcion: uno<FiltroSiNo>(
      params.get("desc"),
      ["todos", "con", "sin"],
      "todos"
    ),
    tonos: uno<FiltroSiNo>(
      params.get("tonos"),
      ["todos", "con", "sin"],
      "todos"
    ),
    precioMin: numero(params.get("pmin")),
    precioMax: numero(params.get("pmax")),
    orden,
    asc: dir ? dir === "asc" : columnasOrden[orden].ascPorDefecto,
    pagina: Math.max(1, numero(params.get("pagina")) ?? 1),
    porPagina: (TAMANOS_PAGINA as readonly number[]).includes(
      numero(params.get("por")) ?? 0
    )
      ? numero(params.get("por"))!
      : TAMANOS_PAGINA[0],
  }

  const cambiar = React.useCallback(
    (cambios: Record<string, string | number | null>) => {
      setParams(
        (prev) => {
          const sig = new URLSearchParams(prev)
          sig.delete("marca") // formato viejo (una sola marca)
          for (const [k, v] of Object.entries(cambios)) {
            if (v === null || v === "" || v === "todos") sig.delete(k)
            else sig.set(k, String(v))
          }
          // Cualquier cambio que no sea de pagina vuelve a la primera.
          if (!("pagina" in cambios)) sig.delete("pagina")
          return sig
        },
        { replace: true }
      )
    },
    [setParams]
  )

  /** Click en un encabezado: ascendente → descendente → orden por defecto. */
  const ordenarPor = React.useCallback(
    (columna: ColumnaOrden) => {
      const primeraDireccion = columnasOrden[columna].ascPorDefecto
      if (filtros.orden !== columna) {
        cambiar({ orden: columna, dir: primeraDireccion ? "asc" : "desc" })
      } else if (filtros.asc === primeraDireccion) {
        cambiar({ orden: columna, dir: primeraDireccion ? "desc" : "asc" })
      } else {
        cambiar({ orden: null, dir: null })
      }
    },
    [filtros.orden, filtros.asc, cambiar]
  )

  const cantidadFiltrosPanel =
    Number(filtros.stock !== "todos") +
    Number(filtros.foto !== "todos") +
    Number(filtros.margen !== "todos") +
    Number(filtros.categoria !== "todos") +
    Number(filtros.descripcion !== "todos") +
    Number(filtros.tonos !== "todos") +
    Number(filtros.precioMin !== null || filtros.precioMax !== null)

  const hayFiltros =
    !!filtros.busqueda || filtros.marcas.length > 0 || cantidadFiltrosPanel > 0

  const limpiar = React.useCallback(() => {
    cambiar({
      q: null,
      marcas: null,
      stock: null,
      foto: null,
      margen: null,
      categoria: null,
      desc: null,
      tonos: null,
      pmin: null,
      pmax: null,
    })
  }, [cambiar])

  return {
    filtros,
    cambiar,
    ordenarPor,
    cantidadFiltrosPanel,
    hayFiltros,
    limpiar,
  }
}
