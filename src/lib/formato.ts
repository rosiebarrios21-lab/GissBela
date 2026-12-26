const miles = new Intl.NumberFormat("es-PY", {
  maximumFractionDigits: 0,
  useGrouping: "always",
})

/** 150000 -> "150.000" */
export function formatoMiles(n: number) {
  return miles.format(n)
}

/** 150000 -> "₲ 150.000" */
export function formatoGs(n: number) {
  return `₲ ${miles.format(n)}`
}

/** "₲ 150.000" -> 150000. Devuelve null si no hay digitos. */
export function parsearEntero(texto: string): number | null {
  const digitos = texto.replace(/\D/g, "")
  if (!digitos) return null
  const n = Number(digitos)
  return Number.isSafeInteger(n) ? n : null
}

const fecha = new Intl.DateTimeFormat("es-PY", {
  dateStyle: "medium",
  timeStyle: "short",
})

export function formatoFecha(iso: string) {
  return fecha.format(new Date(iso))
}

const soloFecha = new Intl.DateTimeFormat("es-PY", { dateStyle: "short" })
const hora = new Intl.DateTimeFormat("es-PY", { timeStyle: "short" })

/** "26/12/2026" */
export function formatoFechaCorta(iso: string) {
  return soloFecha.format(new Date(iso))
}

/** "15:30" */
export function formatoHora(iso: string) {
  return hora.format(new Date(iso))
}

/** 123 -> "000123" (numero de comprobante) */
export function formatoNumeroVenta(id: number) {
  return String(id).padStart(6, "0")
}

/** Convierte errores de Supabase/Postgres en mensajes en español. */
export function mensajeDeError(error: unknown): string {
  const e = error as { code?: string; message?: string } | null
  // Errores de validacion propios (funciones de ventas): el mensaje ya viene en español.
  if (e?.code === "22023" && e.message) return e.message
  switch (e?.code) {
    case "23505":
      return "Ya existe un registro con ese nombre."
    case "23503":
      return "No se puede eliminar porque tiene productos asociados."
    case "23514":
      return "Algún valor no es válido (por ejemplo, un precio negativo)."
    case "42501":
      return "No tenés permiso para hacer esto."
    case "PGRST301":
    case "PGRST303":
      return "Tu sesión venció. Volvé a iniciar sesión."
  }
  if (e?.message?.includes("Failed to fetch")) {
    return "No se pudo conectar con el servidor. Revisá tu conexión."
  }
  return e?.message || "Ocurrió un error inesperado."
}
