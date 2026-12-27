/**
 * Fotos de productos: se aceptan de hasta 4 MB y se guardan en Supabase con
 * 300 KB como máximo (el bucket rechaza lo que pase de ese tamaño).
 *
 * La foto se achica a 1200 px de lado como máximo y se convierte a WebP (o JPG
 * si el navegador no sabe generar WebP). Si todavía pesa más de 300 KB, se baja
 * la calidad y, si hace falta, el tamaño, hasta que entre. Al volver a
 * dibujarla también se descartan los datos EXIF (por ejemplo, la ubicación).
 */

export const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"]
export const MAXIMO_ORIGINAL = 4 * 1024 * 1024 // 4 MB
export const MAXIMO_GUARDADO = 300 * 1024 // 300 KB

const LADO_MAXIMO = 1200
const LADO_MINIMO = 400
const CALIDADES = [0.85, 0.75, 0.65, 0.55, 0.45]

export const formatoPeso = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`
    : `${Math.round(bytes / 1024)} KB`

/** Error con un mensaje para mostrarle al usuario tal cual. */
export class ErrorFoto extends Error {}

/** Revisa el archivo elegido antes de procesarlo. */
export function validarFoto(archivo: File) {
  if (!TIPOS_FOTO.includes(archivo.type))
    throw new ErrorFoto("La foto tiene que ser JPG, PNG o WebP.")
  if (archivo.size > MAXIMO_ORIGINAL)
    throw new ErrorFoto(
      `La foto pesa ${formatoPeso(archivo.size)}: el máximo es ${formatoPeso(MAXIMO_ORIGINAL)}.`
    )
}

function codificar(canvas: HTMLCanvasElement, tipo: string, calidad: number) {
  return new Promise<Blob | null>((r) => canvas.toBlob(r, tipo, calidad))
}

/** Devuelve la foto optimizada (300 KB como máximo), lista para subir. */
export async function optimizarFoto(archivo: File): Promise<File> {
  validarFoto(archivo)

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(archivo)
  } catch {
    throw new ErrorFoto("No se pudo leer la foto. Probá con otra imagen.")
  }

  try {
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d")!
    let tipo = "image/webp"
    let lado = Math.min(LADO_MAXIMO, Math.max(bitmap.width, bitmap.height))

    while (lado >= LADO_MINIMO) {
      const escala = lado / Math.max(bitmap.width, bitmap.height)
      canvas.width = Math.max(1, Math.round(bitmap.width * escala))
      canvas.height = Math.max(1, Math.round(bitmap.height * escala))
      // Fondo blanco: el JPG no tiene transparencia (los PNG transparentes)
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

      for (const calidad of CALIDADES) {
        let blob = await codificar(canvas, tipo, calidad)
        // Algunos navegadores (Safari viejo) no generan WebP: devuelven PNG
        if (blob && blob.type !== tipo && tipo === "image/webp") {
          tipo = "image/jpeg"
          blob = await codificar(canvas, tipo, calidad)
        }
        if (!blob) break
        if (blob.size <= MAXIMO_GUARDADO) {
          const extension = tipo === "image/webp" ? "webp" : "jpg"
          return new File([blob], `foto.${extension}`, { type: tipo })
        }
      }
      lado = Math.round(lado * 0.8)
    }
  } finally {
    bitmap.close()
  }
  throw new ErrorFoto(
    `No se pudo achicar la foto a ${formatoPeso(MAXIMO_GUARDADO)}. Probá con otra imagen.`
  )
}
