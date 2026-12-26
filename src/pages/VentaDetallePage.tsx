import * as React from "react"
import { Link, useParams, useSearchParams } from "react-router"
import { toast } from "sonner"
import {
  ArrowLeftIcon,
  BanIcon,
  CircleCheckIcon,
  DownloadIcon,
  FileTextIcon,
  ImageIcon,
  MessageCircleIcon,
  MoreHorizontalIcon,
  PlusIcon,
  Share2Icon,
} from "lucide-react"

import { ConfirmarEliminacion } from "@/components/ConfirmarEliminacion"
import { enlaceWhatsapp } from "@/features/clientes/whatsapp"
import {
  metodosPago,
  useAnularVenta,
  useVenta,
  type VentaCompleta,
} from "@/features/ventas/api"
import {
  compartirArchivo,
  descargar,
  contactoComprobante,
  generarImagen,
  generarPdf,
  nombreArchivo,
} from "@/features/ventas/comprobante"
import { useConfiguracionActual } from "@/features/catalogo/configuracion"
import { negocio } from "@/features/ventas/negocio"
import {
  formatoFecha,
  formatoGs,
  formatoMiles,
  formatoNumeroVenta,
  mensajeDeError,
} from "@/lib/formato"
import type { MetodoPago } from "@/lib/supabase"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

function textoResumen(v: VentaCompleta) {
  return `${negocio.nombre} · Comprobante N° ${formatoNumeroVenta(v.id)} · Total ${formatoGs(v.total)}`
}

/** Vista previa: la misma imagen que se comparte. */
function useVistaPrevia(v: VentaCompleta | undefined, contacto: string) {
  const [url, setUrl] = React.useState<string | null>(null)
  const firma = v ? `${v.id}-${v.estado}-${contacto}` : null
  React.useEffect(() => {
    if (!v) return
    let activo = true
    let creada: string | null = null
    generarImagen(v, contacto)
      .then((blob) => {
        if (!activo) return
        creada = URL.createObjectURL(blob)
        setUrl(creada)
      })
      .catch(() => activo && setUrl(null))
    return () => {
      activo = false
      if (creada) URL.revokeObjectURL(creada)
    }
    // Se regenera solo si cambia la venta, su estado o los datos de contacto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma])
  return url
}

export function VentaDetallePage() {
  const id = Number(useParams().id)
  const [params] = useSearchParams()
  const recienCreada = params.get("nueva") === "1"
  const { data: v, isPending, error } = useVenta(id)
  const anular = useAnularVenta()
  const contacto = contactoComprobante(useConfiguracionActual())
  const vistaPrevia = useVistaPrevia(v, contacto)
  const [generando, setGenerando] = React.useState<"pdf" | "png" | null>(null)
  const [confirmarAnular, setConfirmarAnular] = React.useState(false)

  async function obtener(tipo: "pdf" | "png") {
    if (!v) throw new Error("Venta no cargada")
    return tipo === "pdf" ? generarPdf(v, contacto) : generarImagen(v, contacto)
  }

  async function compartir(tipo: "pdf" | "png") {
    if (!v) return
    setGenerando(tipo)
    try {
      const blob = await obtener(tipo)
      const r = await compartirArchivo(
        blob,
        nombreArchivo(v, tipo),
        textoResumen(v)
      )
      if (r === "descargado") toast.success("Archivo descargado")
    } catch (e) {
      toast.error(mensajeDeError(e))
    } finally {
      setGenerando(null)
    }
  }

  async function bajar(tipo: "pdf" | "png") {
    if (!v) return
    setGenerando(tipo)
    try {
      descargar(await obtener(tipo), nombreArchivo(v, tipo))
    } catch (e) {
      toast.error(mensajeDeError(e))
    } finally {
      setGenerando(null)
    }
  }

  async function confirmarAnulacion() {
    if (!v) return
    try {
      await anular.mutateAsync(v.id)
      toast.success("Venta anulada. El stock se devolvió.")
    } catch (e) {
      toast.error(mensajeDeError(e))
      throw e
    }
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar la venta</AlertTitle>
        <AlertDescription>{mensajeDeError(error)}</AlertDescription>
      </Alert>
    )
  }
  if (isPending || !v) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-96 w-full max-w-md" />
      </div>
    )
  }

  const anulada = v.estado === "anulada"
  const wa = enlaceWhatsapp(
    v.cliente?.telefono,
    `Hola! Te comparto tu comprobante de ${negocio.nombre}.`
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          asChild
          aria-label="Volver a ventas"
        >
          <Link to="/ventas">
            <ArrowLeftIcon />
          </Link>
        </Button>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-2 font-heading text-lg font-semibold">
            Venta N° {formatoNumeroVenta(v.id)}
            {anulada && <Badge variant="destructive">Anulada</Badge>}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatoFecha(v.creado_en)}
          </span>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Más acciones">
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => bajar("pdf")}>
                <DownloadIcon />
                Descargar PDF
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => bajar("png")}>
                <DownloadIcon />
                Descargar imagen
              </DropdownMenuItem>
            </DropdownMenuGroup>
            {!anulada && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setConfirmarAnular(true)}
                  >
                    <BanIcon />
                    Anular venta
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {recienCreada && !anulada && (
        <Alert>
          <CircleCheckIcon />
          <AlertTitle>¡Venta registrada!</AlertTitle>
          <AlertDescription>
            El stock ya se descontó. Compartí el comprobante con el cliente.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,28rem)_1fr] lg:items-start">
        {/* Vista previa del comprobante */}
        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          {vistaPrevia ? (
            <img
              src={vistaPrevia}
              alt={`Comprobante de la venta ${formatoNumeroVenta(v.id)}`}
              className="w-full"
            />
          ) : (
            <Skeleton className="aspect-[3/4] w-full rounded-none" />
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Compartir con el cliente</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="lg"
                  onClick={() => compartir("png")}
                  disabled={!!generando}
                >
                  {generando === "png" ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <ImageIcon data-icon="inline-start" />
                  )}
                  Imagen
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => compartir("pdf")}
                  disabled={!!generando}
                >
                  {generando === "pdf" ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <FileTextIcon data-icon="inline-start" />
                  )}
                  PDF
                </Button>
              </div>
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Share2Icon className="mt-0.5 size-3.5 shrink-0" />
                En el celular se abre el menú para enviarlo por WhatsApp u otra
                app. En la computadora se descarga.
              </p>
              {wa && (
                <Button variant="ghost" asChild className="self-start">
                  <a href={wa} target="_blank" rel="noreferrer">
                    <MessageCircleIcon data-icon="inline-start" />
                    Abrir chat con{" "}
                    {v.cliente_nombre?.split(" ")[0] ?? "el cliente"}
                  </a>
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Detalle</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Cliente</dt>
                <dd className="font-medium">
                  {v.cliente_nombre ?? "Sin nombre"}
                  {v.cliente_ruc_ci && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      RUC/CI {v.cliente_ruc_ci}
                    </span>
                  )}
                </dd>
                <dt className="text-muted-foreground">Precios</dt>
                <dd className="capitalize">{v.tipo_precio}</dd>
                <dt className="text-muted-foreground">Pago</dt>
                <dd>
                  {metodosPago[v.metodo_pago as MetodoPago] ?? v.metodo_pago}
                </dd>
                <dt className="text-muted-foreground">Productos</dt>
                <dd>
                  {v.venta_items.length} (
                  {formatoMiles(
                    v.venta_items.reduce((s, i) => s + i.cantidad, 0)
                  )}{" "}
                  unidades)
                </dd>
                {v.descuento > 0 && (
                  <>
                    <dt className="text-muted-foreground">Descuento</dt>
                    <dd className="tabular-nums">{formatoGs(v.descuento)}</dd>
                  </>
                )}
                <dt className="text-muted-foreground">Entrega</dt>
                <dd>
                  {v.con_envio
                    ? `Envío · ${v.costo_envio > 0 ? formatoGs(v.costo_envio) : "sin costo"}`
                    : "Retira en el local"}
                  {v.con_envio && v.direccion_envio && (
                    <span className="block text-muted-foreground">
                      {v.direccion_envio}
                    </span>
                  )}
                </dd>
                <dt className="text-muted-foreground">Total</dt>
                <dd className="font-heading text-lg font-bold tabular-nums">
                  {formatoGs(v.total)}
                </dd>
                {anulada && v.anulada_en && (
                  <>
                    <dt className="text-muted-foreground">Anulada</dt>
                    <dd>{formatoFecha(v.anulada_en)}</dd>
                  </>
                )}
              </dl>
            </CardContent>
          </Card>

          <Button variant="outline" asChild className="self-start">
            <Link to="/ventas/nueva">
              <PlusIcon data-icon="inline-start" />
              Nueva venta
            </Link>
          </Button>
        </div>
      </div>

      <ConfirmarEliminacion
        open={confirmarAnular}
        onOpenChange={setConfirmarAnular}
        titulo="¿Anular esta venta?"
        descripcion={
          <>
            La venta N° {formatoNumeroVenta(v.id)} queda marcada como anulada y
            se devuelve al stock lo que se había descontado. No se puede
            deshacer.
          </>
        }
        textoConfirmar="Anular venta"
        onConfirmar={confirmarAnulacion}
      />
    </div>
  )
}
