import {
  BathIcon,
  BrushIcon,
  DropletsIcon,
  EyeIcon,
  GemIcon,
  SunIcon,
} from "lucide-react"
import type * as React from "react"

import { CabelloIcon, LabiosIcon } from "@/features/productos/iconos-categoria"

type Icono = React.ComponentType<{ className?: string }>

/** Categorias de producto (deben coincidir con el check de la base). */
export const categorias = [
  { valor: "labios", nombre: "Labios", icono: LabiosIcon },
  { valor: "ojos", nombre: "Ojos y cejas", icono: EyeIcon },
  { valor: "rostro", nombre: "Rostro", icono: BrushIcon },
  { valor: "skincare", nombre: "Skincare", icono: DropletsIcon },
  { valor: "solar", nombre: "Protección solar", icono: SunIcon },
  { valor: "cabello", nombre: "Cabello", icono: CabelloIcon },
  { valor: "cuerpo", nombre: "Cuerpo", icono: BathIcon },
  { valor: "accesorios", nombre: "Accesorios", icono: GemIcon },
] as const satisfies readonly {
  valor: string
  nombre: string
  icono: Icono
}[]

export type Categoria = (typeof categorias)[number]["valor"]

export const valoresCategoria = categorias.map((c) => c.valor) as [
  Categoria,
  ...Categoria[],
]

export const datosCategoria = (valor: string | null | undefined) =>
  categorias.find((c) => c.valor === valor) ?? null
