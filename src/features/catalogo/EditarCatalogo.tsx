import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
  AtSignIcon,
  CheckCircle2Icon,
  ImageOffIcon,
  PencilIcon,
  SearchIcon,
  TextIcon,
} from "lucide-react"
import { toast } from "sonner"

import { enlaceWhatsapp } from "@/features/clientes/whatsapp"
import {
  useConfiguracion,
  useGuardarConfiguracion,
  type ConfiguracionCatalogo,
} from "@/features/catalogo/configuracion"
import type { ProductoConMarca } from "@/features/productos/api"
import { ProductoFormDialog } from "@/features/productos/ProductoFormDialog"
import { formatoGs, mensajeDeError } from "@/lib/formato"
import { supabase, urlFoto } from "@/lib/supabase"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

export function EditarCatalogo() {
  return (
    <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)] xl:items-start">
      <DatosCatalogo />
      <ProductosCatalogo />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Datos del negocio
// ---------------------------------------------------------------------------

function DatosCatalogo() {
  const { data, isPending } = useConfiguracion()
  const guardar = useGuardarConfiguracion()
  const [form, setForm] = React.useState<ConfiguracionCatalogo | null>(null)

  // Carga inicial (y despues de guardar) desde la base
  const [base, setBase] = React.useState(data)
  if (data && data !== base) {
    setBase(data)
    setForm(data)
  }

  const valores = form ?? data
  const cambiar = (campo: keyof ConfiguracionCatalogo) => (valor: string) =>
    setForm((f) => ({ ...(f ?? data!), [campo]: valor }))

  const whatsappInvalido =
    !!valores?.whatsapp.trim() && !enlaceWhatsapp(valores.whatsapp)
  const hayCambios =
    !!form &&
    !!data &&
    (Object.keys(form) as (keyof ConfiguracionCatalogo)[]).some(
      (k) => form[k].trim() !== data[k].trim()
    )

  async function onGuardar(e: React.FormEvent) {
    e.preventDefault()
    if (!form || whatsappInvalido) return
    try {
      await guardar.mutateAsync(form)
      toast.success("Datos del catálogo guardados")
    } catch (err) {
      toast.error(mensajeDeError(err))
    }
  }

  return (
    <Card className="xl:sticky xl:top-20">
      <CardHeader>
        <CardTitle>Datos del negocio</CardTitle>
        <CardDescription>
          Aparecen en el catálogo y en los comprobantes de venta.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isPending || !valores ? (
          <div className="flex flex-col gap-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : (
          <form onSubmit={onGuardar}>
            <FieldGroup className="gap-4">
              <Field data-invalid={whatsappInvalido || undefined}>
                <FieldLabel htmlFor="conf-whatsapp">WhatsApp</FieldLabel>
                <Input
                  id="conf-whatsapp"
                  type="tel"
                  inputMode="tel"
                  maxLength={30}
                  placeholder="0981 123 456"
                  value={valores.whatsapp}
                  onChange={(e) => cambiar("whatsapp")(e.target.value)}
                  aria-invalid={whatsappInvalido}
                />
                {whatsappInvalido ? (
                  <FieldError>
                    No parece un celular. Escribilo como 0981 123 456.
                  </FieldError>
                ) : (
                  <FieldDescription>
                    Activa el botón “Consultar” de cada producto. Vacío = sin
                    botón.
                  </FieldDescription>
                )}
              </Field>
              <Field>
                <FieldLabel htmlFor="conf-instagram">Instagram</FieldLabel>
                <InputGroup>
                  <InputGroupAddon>
                    <AtSignIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="conf-instagram"
                    maxLength={60}
                    placeholder="gissbela"
                    autoCapitalize="none"
                    value={valores.instagram}
                    onChange={(e) => cambiar("instagram")(e.target.value)}
                  />
                </InputGroup>
              </Field>
              <Field>
                <FieldLabel htmlFor="conf-direccion">Dirección</FieldLabel>
                <Input
                  id="conf-direccion"
                  maxLength={200}
                  placeholder="Opcional"
                  value={valores.direccion}
                  onChange={(e) => cambiar("direccion")(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="conf-lema">Frase de portada</FieldLabel>
                <Textarea
                  id="conf-lema"
                  rows={2}
                  maxLength={160}
                  placeholder="Belleza y cuidado personal, al mejor precio."
                  value={valores.lema}
                  onChange={(e) => cambiar("lema")(e.target.value)}
                />
                <FieldDescription>
                  Va debajo del logo del catálogo.
                </FieldDescription>
              </Field>
              <Button
                type="submit"
                disabled={!hayCambios || whatsappInvalido || guardar.isPending}
              >
                {guardar.isPending && <Spinner data-icon="inline-start" />}
                Guardar cambios
              </Button>
            </FieldGroup>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Fotos y descripciones de los productos
// ---------------------------------------------------------------------------

type FiltroFaltantes = "todos" | "sin-foto" | "sin-descripcion"

const sinDescripcion = (p: ProductoConMarca) => !p.descripcion?.trim()

const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

function useProductosCatalogo() {
  return useQuery({
    // Prefijo "productos": se refresca solo al guardar un producto
    queryKey: ["productos", "catalogo-edicion"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("productos")
        .select(
          "*, marca:marcas(id, nombre), tonos:producto_tonos(id, nombre, stock, orden)"
        )
        .order("orden", { referencedTable: "producto_tonos" })
        .order("nombre")
      if (error) throw error
      return data as ProductoConMarca[]
    },
  })
}

function ProductosCatalogo() {
  const { data: productos, isPending } = useProductosCatalogo()
  const [filtro, setFiltro] = React.useState<FiltroFaltantes>("todos")
  const [texto, setTexto] = React.useState("")
  const [editando, setEditando] = React.useState<ProductoConMarca | null>(null)
  const [abierto, setAbierto] = React.useState(false)

  const total = productos?.length ?? 0
  const conFoto = productos?.filter((p) => p.foto_path).length ?? 0
  const conDescripcion =
    productos?.filter((p) => !sinDescripcion(p)).length ?? 0

  const visibles = React.useMemo(() => {
    const q = normalizar(texto.trim())
    return (productos ?? []).filter(
      (p) =>
        (filtro === "todos" ||
          (filtro === "sin-foto" && !p.foto_path) ||
          (filtro === "sin-descripcion" && sinDescripcion(p))) &&
        (!q || normalizar(`${p.nombre} ${p.marca?.nombre ?? ""}`).includes(q))
    )
  }, [productos, filtro, texto])

  function editar(p: ProductoConMarca) {
    setEditando(p)
    setAbierto(true)
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Fotos y descripciones</CardTitle>
        <CardDescription>
          Tocá un producto para cambiar su foto, descripción, nombre o precios.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Progreso etiqueta="Con foto" valor={conFoto} total={total} />
          <Progreso
            etiqueta="Con descripción"
            valor={conDescripcion}
            total={total}
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <InputGroup className="sm:max-w-64">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              placeholder="Buscar producto..."
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              aria-label="Buscar producto"
            />
          </InputGroup>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={1}
            value={filtro}
            onValueChange={(v) => v && setFiltro(v as FiltroFaltantes)}
            aria-label="Mostrar"
            className="flex-wrap"
          >
            <ToggleGroupItem value="todos">Todos</ToggleGroupItem>
            <ToggleGroupItem value="sin-foto">
              Sin foto ({total - conFoto})
            </ToggleGroupItem>
            <ToggleGroupItem value="sin-descripcion">
              Sin descripción ({total - conDescripcion})
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
          {isPending
            ? Array.from({ length: 6 }, (_, i) => (
                <li key={i}>
                  <Skeleton className="aspect-[3/4] rounded-xl" />
                </li>
              ))
            : visibles.map((p) => (
                <li key={p.id}>
                  <TarjetaEdicion producto={p} onEditar={() => editar(p)} />
                </li>
              ))}
        </ul>

        {!isPending && visibles.length === 0 && (
          <p className="flex items-center justify-center gap-2 py-10 text-center text-muted-foreground">
            {filtro === "todos" ? (
              "No hay productos con esa búsqueda."
            ) : (
              <>
                <CheckCircle2Icon className="size-5 text-primary" />
                ¡Todo completo en este filtro!
              </>
            )}
          </p>
        )}
      </CardContent>

      <ProductoFormDialog
        open={abierto}
        onOpenChange={setAbierto}
        producto={editando}
      />
    </Card>
  )
}

function Progreso({
  etiqueta,
  valor,
  total,
}: {
  etiqueta: string
  valor: number
  total: number
}) {
  const pct = total ? Math.round((valor / total) * 100) : 0
  return (
    <div className="rounded-lg border bg-muted/40 p-3">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{etiqueta}</span>
        <span className="font-heading font-semibold tabular-nums">
          {valor}/{total}
        </span>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={etiqueta}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

function TarjetaEdicion({
  producto,
  onEditar,
}: {
  producto: ProductoConMarca
  onEditar: () => void
}) {
  const src = urlFoto(producto.foto_path)
  const faltaDescripcion = sinDescripcion(producto)
  return (
    <button
      type="button"
      onClick={onEditar}
      className="group flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card text-left shadow-sm transition-shadow outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
      aria-label={`Editar ${producto.nombre}`}
    >
      <div className="relative aspect-square overflow-hidden bg-muted">
        {src ? (
          <img
            src={src}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1 text-muted-foreground">
            <ImageOffIcon className="size-8 opacity-50" />
            <span className="text-xs">Agregar foto</span>
          </div>
        )}
        <span className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-background/90 text-foreground opacity-90 shadow-sm transition-opacity group-hover:opacity-100">
          <PencilIcon className="size-4" />
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="line-clamp-2 font-heading text-sm leading-snug font-semibold">
          {producto.nombre}
        </p>
        <p
          className={cn(
            "line-clamp-2 text-xs",
            faltaDescripcion
              ? "text-muted-foreground/70 italic"
              : "text-muted-foreground"
          )}
        >
          {faltaDescripcion ? "Sin descripción" : producto.descripcion}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
          <span className="text-xs font-semibold whitespace-nowrap text-primary tabular-nums">
            {formatoGs(producto.precio_minorista)}
          </span>
          {(!src || faltaDescripcion) && (
            <Badge variant="secondary" className="ml-auto gap-1">
              {!src ? <ImageOffIcon /> : <TextIcon />}
              Falta
            </Badge>
          )}
        </div>
      </div>
    </button>
  )
}
