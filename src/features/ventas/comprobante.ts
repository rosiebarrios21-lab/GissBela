/**
 * Comprobante de venta para compartir con el cliente, en PDF o imagen PNG.
 *
 * El diseño se escribe una sola vez (dibujarComprobante) contra una interfaz
 * de dibujo minima (Lienzo), que tiene dos implementaciones: jsPDF (vector,
 * con saltos de pagina) y Canvas 2D del navegador (imagen de una pieza).
 */
import { metodosPago, type VentaCompleta } from "@/features/ventas/api"
import { negocio } from "@/features/ventas/negocio"
import {
  formatoFechaCorta,
  formatoHora,
  formatoMiles,
  formatoNumeroVenta,
} from "@/lib/formato"
import type { MetodoPago } from "@/lib/supabase"

// Paleta de la marca
const ROJO = "#a2161a"
const BORDO = "#3d0605"
const TEXTO = "#1f1414"
const SUAVE = "#7a6a66"
const LINEA = "#e6dcd3"
const FONDO_FILA = "#faf5ee"

/** "Gs. 150.000": jsPDF con fuentes estandar no tiene el simbolo ₲. */
const gs = (n: number) => `Gs. ${formatoMiles(n)}`

type OpcionesTexto = {
  tam: number
  negrita?: boolean
  color?: string
  alinear?: "izq" | "der" | "centro"
}

interface Lienzo {
  /** Ancho util de dibujo en puntos */
  readonly ancho: number
  medir(texto: string, tam: number, negrita?: boolean): number
  texto(texto: string, x: number, y: number, o: OpcionesTexto): void
  linea(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    grosor?: number
  ): void
  rect(x: number, y: number, w: number, h: number, color: string): void
  imagen(
    img: HTMLImageElement,
    x: number,
    y: number,
    w: number,
    h: number
  ): void
  /** Si lo que sigue (alto) no entra en la pagina, pasa a otra y devuelve el nuevo y. */
  asegurarEspacio(y: number, alto: number): number
}

/** Corta un texto en lineas que entren en maxAncho. */
function partirTexto(
  l: Lienzo,
  texto: string,
  tam: number,
  maxAncho: number,
  negrita = false
) {
  const lineas: string[] = []
  let actual = ""
  for (const palabra of texto.split(/\s+/)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra
    if (l.medir(prueba, tam, negrita) <= maxAncho || !actual) actual = prueba
    else {
      lineas.push(actual)
      actual = palabra
    }
  }
  if (actual) lineas.push(actual)
  return lineas
}

// ---------------------------------------------------------------------------
// Diseño (comun a PDF e imagen). Devuelve el alto total usado.
// ---------------------------------------------------------------------------

const M = 28 // margen

function dibujarComprobante(
  l: Lienzo,
  v: VentaCompleta,
  logo: HTMLImageElement | null,
  contacto: string
) {
  const W = l.ancho
  const der = W - M
  let y = M

  // Encabezado: logo + marca / tipo de documento + numero
  if (logo) l.imagen(logo, M, y - 4, 44, 44)
  const xMarca = logo ? M + 52 : M
  l.texto(negocio.nombre, xMarca, y + 18, {
    tam: 20,
    negrita: true,
    color: ROJO,
  })
  l.texto(negocio.subtitulo.toUpperCase(), xMarca, y + 32, {
    tam: 7.5,
    color: BORDO,
  })

  l.texto("COMPROBANTE DE VENTA", der, y + 10, {
    tam: 8,
    negrita: true,
    color: SUAVE,
    alinear: "der",
  })
  l.texto(`N° ${formatoNumeroVenta(v.id)}`, der, y + 26, {
    tam: 15,
    negrita: true,
    color: TEXTO,
    alinear: "der",
  })
  l.texto(
    `${formatoFechaCorta(v.creado_en)}  ${formatoHora(v.creado_en)}`,
    der,
    y + 39,
    {
      tam: 8.5,
      color: SUAVE,
      alinear: "der",
    }
  )
  y += 50

  if (contacto) {
    l.texto(contacto, M, y + 6, { tam: 7.5, color: SUAVE })
    y += 12
  }

  l.rect(M, y + 6, W - 2 * M, 2, ROJO)
  y += 20

  // Cliente
  const nombre = v.cliente_nombre ?? "Sin nombre"
  l.texto("CLIENTE", M, y + 6, { tam: 7, negrita: true, color: SUAVE })
  y += 18
  for (const linea of partirTexto(l, nombre, 11, W - 2 * M, true)) {
    l.texto(linea, M, y, { tam: 11, negrita: true, color: TEXTO })
    y += 14
  }
  const datosCliente = [
    v.cliente_ruc_ci && `RUC/CI: ${v.cliente_ruc_ci}`,
    v.cliente?.telefono && `Tel.: ${v.cliente.telefono}`,
  ]
    .filter(Boolean)
    .join("   ")
  if (datosCliente) {
    l.texto(datosCliente, M, y, { tam: 8.5, color: SUAVE })
    y += 12
  }
  y += 10

  // Tabla de productos
  const colCant = M + 6
  const colDesc = M + 34
  const colPU = der - 78
  const colSub = der - 6
  const anchoDesc = colPU - colDesc - 56

  const encabezado = (yy: number) => {
    l.rect(M, yy, W - 2 * M, 20, BORDO)
    const t = { tam: 7.5, negrita: true, color: "#ffffff" } as const
    l.texto("CANT.", colCant, yy + 13, t)
    l.texto("DESCRIPCIÓN", colDesc, yy + 13, t)
    l.texto("P. UNIT.", colPU, yy + 13, { ...t, alinear: "der" })
    l.texto("SUBTOTAL", colSub, yy + 13, { ...t, alinear: "der" })
    return yy + 20
  }
  y = encabezado(y)

  v.venta_items.forEach((it, i) => {
    const lineas = partirTexto(l, it.descripcion, 9, anchoDesc)
    const alto = 10 + lineas.length * 12
    const yAntes = y
    y = l.asegurarEspacio(y, alto)
    if (y !== yAntes) y = encabezado(y) // pagina nueva: repetir encabezado
    if (i % 2 === 1) l.rect(M, y, W - 2 * M, alto, FONDO_FILA)
    const base = y + 15
    l.texto(formatoMiles(it.cantidad), colCant + 8, base, {
      tam: 9,
      color: TEXTO,
      alinear: "centro",
    })
    lineas.forEach((ln, k) =>
      l.texto(ln, colDesc, base + k * 12, { tam: 9, color: TEXTO })
    )
    l.texto(gs(it.precio_unitario), colPU, base, {
      tam: 9,
      color: SUAVE,
      alinear: "der",
    })
    l.texto(gs(it.subtotal ?? it.cantidad * it.precio_unitario), colSub, base, {
      tam: 9,
      negrita: true,
      color: TEXTO,
      alinear: "der",
    })
    y += alto
  })
  l.linea(M, y, der, y, LINEA, 1)
  y += 10

  // Totales
  y = l.asegurarEspacio(y, 90)
  const xEtiqueta = der - 170
  const filaTotal = (etiqueta: string, valor: string) => {
    l.texto(etiqueta, xEtiqueta, y + 10, { tam: 9, color: SUAVE })
    l.texto(valor, colSub, y + 10, { tam: 9, color: TEXTO, alinear: "der" })
    y += 15
  }
  const unidades = v.venta_items.reduce((s, i) => s + i.cantidad, 0)
  filaTotal(
    `Subtotal (${unidades} ${unidades === 1 ? "unidad" : "unidades"})`,
    gs(v.subtotal)
  )
  if (v.descuento > 0) filaTotal("Descuento", `- ${gs(v.descuento)}`)
  if (v.con_envio)
    filaTotal("Envío", v.costo_envio > 0 ? gs(v.costo_envio) : "Sin costo")
  y += 4
  l.rect(xEtiqueta - 10, y, der - xEtiqueta + 10, 30, ROJO)
  l.texto("TOTAL", xEtiqueta, y + 19, {
    tam: 10,
    negrita: true,
    color: "#ffffff",
  })
  l.texto(gs(v.total), colSub, y + 20, {
    tam: 14,
    negrita: true,
    color: "#ffffff",
    alinear: "der",
  })
  y += 42

  l.texto(
    `Pago: ${metodosPago[v.metodo_pago as MetodoPago] ?? v.metodo_pago}`,
    M,
    y,
    {
      tam: 8.5,
      color: SUAVE,
    }
  )
  y += 12
  const entrega = v.con_envio
    ? `Entrega: envío${v.direccion_envio ? ` a ${v.direccion_envio}` : ""}`
    : "Entrega: retira en el local"
  for (const linea of partirTexto(l, entrega, 8.5, W - 2 * M)) {
    y = l.asegurarEspacio(y, 12)
    l.texto(linea, M, y, { tam: 8.5, color: SUAVE })
    y += 12
  }
  if (v.notas) {
    for (const linea of partirTexto(l, `Notas: ${v.notas}`, 8.5, W - 2 * M)) {
      y = l.asegurarEspacio(y, 12)
      l.texto(linea, M, y, { tam: 8.5, color: SUAVE })
      y += 12
    }
  }

  if (v.estado === "anulada") {
    y += 8
    l.rect(M, y, W - 2 * M, 24, "#fde8e8")
    l.texto("VENTA ANULADA", W / 2, y + 16, {
      tam: 11,
      negrita: true,
      color: ROJO,
      alinear: "centro",
    })
    y += 30
  }

  // Pie
  y = l.asegurarEspacio(y + 14, 40)
  l.linea(M, y, der, y, LINEA, 1)
  l.texto(negocio.mensajeFinal, W / 2, y + 18, {
    tam: 11,
    negrita: true,
    color: ROJO,
    alinear: "centro",
  })
  l.texto(negocio.aviso, W / 2, y + 31, {
    tam: 7,
    color: SUAVE,
    alinear: "centro",
  })
  return y + 31 + M
}

// ---------------------------------------------------------------------------
// Recursos
// ---------------------------------------------------------------------------

function cargarLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = "/logo-labios.png"
  })
}

export function nombreArchivo(v: { id: number }, ext: "pdf" | "png") {
  return `GissBela-venta-${formatoNumeroVenta(v.id)}.${ext}`
}

/**
 * Las fuentes estandar del PDF solo tienen caracteres latinos (WinAnsi).
 * Algunos navegadores (Safari) formatean la hora con espacios especiales: se normalizan.
 */
function paraPdf(t: string) {
  return t
    .replace(/[\u00a0\u2007\u2009\u202f]/g, " ")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^\x20-\x7e\u00a1-\u00ff·]/g, "")
}

// ---------------------------------------------------------------------------
// PDF (jsPDF se carga solo cuando hace falta)
// ---------------------------------------------------------------------------

/** "0981 123 456  ·  @gissbela  ·  Asuncion" (omite lo que este vacio). */
export function contactoComprobante(c: {
  whatsapp: string
  instagram: string
  direccion: string
}) {
  const ig = c.instagram.trim().replace(/^@+/, "")
  return [c.whatsapp.trim(), ig && `@${ig}`, c.direccion.trim()]
    .filter(Boolean)
    .join("  ·  ")
}

/**
 * contacto: linea con WhatsApp, Instagram y direccion (de la configuracion),
 * ya armada con contactoComprobante(). Vacia = no se muestra.
 */
export async function generarPdf(
  v: VentaCompleta,
  contacto = ""
): Promise<Blob> {
  const [{ jsPDF }, logo] = await Promise.all([import("jspdf"), cargarLogo()])
  // A5 vertical: 420 x 595 pt
  const doc = new jsPDF({ unit: "pt", format: "a5", compress: true })
  const ancho = doc.internal.pageSize.getWidth()
  const altoPagina = doc.internal.pageSize.getHeight()
  doc.setProperties({
    title: `Comprobante ${formatoNumeroVenta(v.id)} - ${negocio.nombre}`,
  })

  const lienzo: Lienzo = {
    ancho,
    medir(t, tam, negrita) {
      doc.setFont("helvetica", negrita ? "bold" : "normal")
      doc.setFontSize(tam)
      return doc.getTextWidth(paraPdf(t))
    },
    texto(t, x, y, o) {
      doc.setFont("helvetica", o.negrita ? "bold" : "normal")
      doc.setFontSize(o.tam)
      doc.setTextColor(o.color ?? TEXTO)
      const align =
        o.alinear === "der"
          ? "right"
          : o.alinear === "centro"
            ? "center"
            : "left"
      doc.text(paraPdf(t), x, y, { align })
    },
    linea(x1, y1, x2, y2, color, grosor = 1) {
      doc.setDrawColor(color)
      doc.setLineWidth(grosor)
      doc.line(x1, y1, x2, y2)
    },
    rect(x, y, w, h, color) {
      doc.setFillColor(color)
      doc.rect(x, y, w, h, "F")
    },
    imagen(img, x, y, w, h) {
      doc.addImage(img, "PNG", x, y, w, h)
    },
    asegurarEspacio(y, alto) {
      if (y + alto <= altoPagina - M) return y
      doc.addPage()
      return M
    },
  }

  dibujarComprobante(lienzo, v, logo, contacto)

  const paginas = doc.getNumberOfPages()
  if (paginas > 1) {
    for (let p = 1; p <= paginas; p++) {
      doc.setPage(p)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(7)
      doc.setTextColor(SUAVE)
      doc.text(`Página ${p} de ${paginas}`, ancho / 2, altoPagina - 12, {
        align: "center",
      })
    }
  }
  return doc.output("blob")
}

// ---------------------------------------------------------------------------
// Imagen PNG (Canvas del navegador, sin dependencias)
// ---------------------------------------------------------------------------

const FUENTE = '"Josefin Sans Variable", "Josefin Sans", system-ui, sans-serif'

export async function generarImagen(
  v: VentaCompleta,
  contacto = ""
): Promise<Blob> {
  const logo = await cargarLogo()
  await Promise.all([
    document.fonts.load(`400 12px ${FUENTE}`),
    document.fonts.load(`700 12px ${FUENTE}`),
  ]).catch(() => undefined)

  const ANCHO = 420 // mismo sistema de coordenadas que el PDF
  const ESCALA = 1080 / ANCHO // imagen final de 1080 px de ancho (nitida en celulares)

  const crearLienzo = (ctx: CanvasRenderingContext2D): Lienzo => {
    const fuente = (tam: number, negrita?: boolean) =>
      `${negrita ? 700 : 400} ${tam}px ${FUENTE}`
    return {
      ancho: ANCHO,
      medir(t, tam, negrita) {
        ctx.font = fuente(tam, negrita)
        return ctx.measureText(t).width
      },
      texto(t, x, y, o) {
        ctx.font = fuente(o.tam, o.negrita)
        ctx.fillStyle = o.color ?? TEXTO
        ctx.textAlign =
          o.alinear === "der"
            ? "right"
            : o.alinear === "centro"
              ? "center"
              : "left"
        ctx.fillText(t, x, y)
      },
      linea(x1, y1, x2, y2, color, grosor = 1) {
        ctx.strokeStyle = color
        ctx.lineWidth = grosor
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.stroke()
      },
      rect(x, y, w, h, color) {
        ctx.fillStyle = color
        ctx.fillRect(x, y, w, h)
      },
      imagen(img, x, y, w, h) {
        ctx.drawImage(img, x, y, w, h)
      },
      asegurarEspacio: (y) => y, // una sola pieza: no hay paginas
    }
  }

  // 1) Medir el alto con un lienzo auxiliar; 2) dibujar en el definitivo.
  const medidor = document.createElement("canvas").getContext("2d")!
  const alto = Math.ceil(
    dibujarComprobante(crearLienzo(medidor), v, logo, contacto)
  )

  const canvas = document.createElement("canvas")
  canvas.width = Math.round(ANCHO * ESCALA)
  canvas.height = Math.round(alto * ESCALA)
  const ctx = canvas.getContext("2d")!
  ctx.scale(ESCALA, ESCALA)
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, ANCHO, alto)
  ctx.textBaseline = "alphabetic"
  dibujarComprobante(crearLienzo(ctx), v, logo, contacto)

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("No se pudo crear la imagen"))),
      "image/png"
    )
  )
}

// ---------------------------------------------------------------------------
// Compartir / descargar
// ---------------------------------------------------------------------------

export function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Abre el menu de compartir del sistema (WhatsApp, Instagram, mail...) si el
 * dispositivo puede compartir archivos; si no, descarga el archivo.
 */
export async function compartirArchivo(
  blob: Blob,
  nombre: string,
  texto: string
): Promise<"compartido" | "descargado" | "cancelado"> {
  const archivo = new File([blob], nombre, { type: blob.type })
  if (
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [archivo] })
  ) {
    try {
      await navigator.share({ files: [archivo], title: nombre, text: texto })
      return "compartido"
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return "cancelado"
      // Otro error (p. ej. permiso): caer en la descarga
    }
  }
  descargar(blob, nombre)
  return "descargado"
}
