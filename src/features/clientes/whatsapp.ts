/**
 * Arma el enlace de WhatsApp para un telefono paraguayo.
 * "0981 123 456" -> "https://wa.me/595981123456". Devuelve null si no parece un celular.
 */
export function enlaceWhatsapp(
  telefono: string | null | undefined,
  texto?: string
) {
  if (!telefono) return null
  let d = telefono.replace(/\D/g, "")
  if (d.startsWith("00")) d = d.slice(2)
  if (d.startsWith("0")) d = "595" + d.slice(1)
  else if (d.length === 9 && d.startsWith("9")) d = "595" + d
  if (d.length < 11) return null
  const q = texto ? `?text=${encodeURIComponent(texto)}` : ""
  return `https://wa.me/${d}${q}`
}
