import * as React from "react"
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import { PlusIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"

import { useMarcas } from "@/features/marcas/api"
import { MarcaFormDialog } from "@/features/marcas/MarcaFormDialog"
import {
  useGuardarProducto,
  type CambioFoto,
  type ProductoConMarca,
} from "@/features/productos/api"
import { FotoInput } from "@/features/productos/FotoInput"
import { NumeroInput } from "@/features/productos/NumeroInput"
import { categorias, valoresCategoria } from "@/features/productos/categorias"
import { useEsTactil } from "@/hooks/use-tactil"
import { mensajeDeError } from "@/lib/formato"
import { urlFoto } from "@/lib/supabase"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"

/** Entero >= 0 obligatorio. Acepta null en el formulario y muestra `mensaje`. */
function entero(mensaje: string) {
  return z
    .number()
    .int()
    .min(0, "No puede ser negativo")
    .max(Number.MAX_SAFE_INTEGER)
    .nullable()
    .transform((v, ctx) => {
      if (v === null) {
        ctx.addIssue({ code: "custom", message: mensaje })
        return z.NEVER
      }
      return v
    })
}

const esquema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Ingresá un nombre")
    .max(200, "Máximo 200 caracteres"),
  descripcion: z
    .string()
    .trim()
    .max(5000, "Máximo 5000 caracteres")
    .transform((v) => v || null),
  marca_id: z
    .number()
    .nullable()
    .transform((v, ctx) => {
      if (v === null) {
        ctx.addIssue({ code: "custom", message: "Elegí una marca" })
        return z.NEVER
      }
      return v
    }),
  precio_compra: entero("Ingresá el precio de compra"),
  precio_minorista: entero("Ingresá el precio minorista"),
  precio_mayorista: entero("Ingresá el precio mayorista"),
  stock: entero("Ingresá el stock"),
  categoria: z.enum(valoresCategoria).nullable(),
  tonos: z
    .array(
      z.object({
        id: z.number().optional(),
        nombre: z
          .string()
          .trim()
          .min(1, "Escribí el tono")
          .max(60, "Máximo 60 caracteres"),
        stock: entero("Stock"),
      })
    )
    .superRefine((tonos, ctx) => {
      const vistos = new Map<string, number>()
      tonos.forEach((t, i) => {
        const clave = t.nombre.trim().toLowerCase()
        if (!clave) return
        if (vistos.has(clave))
          ctx.addIssue({
            code: "custom",
            path: [i, "nombre"],
            message: "Tono repetido",
          })
        else vistos.set(clave, i)
      })
    }),
})

type Entrada = z.input<typeof esquema>
type Salida = z.output<typeof esquema>

const vacio: Entrada = {
  nombre: "",
  descripcion: "",
  marca_id: null,
  precio_compra: null,
  precio_minorista: null,
  precio_mayorista: null,
  stock: 0,
  categoria: null,
  tonos: [],
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  producto?: ProductoConMarca | null
}

export function ProductoFormDialog({ open, onOpenChange, producto }: Props) {
  const guardar = useGuardarProducto()
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !guardar.isPending && onOpenChange(o)}
    >
      <DialogContent
        className="top-0 left-0 h-dvh max-h-dvh max-w-full translate-x-0 translate-y-0 overflow-y-auto rounded-none pt-[max(1rem,env(safe-area-inset-top))] sm:top-1/2 sm:left-1/2 sm:h-auto sm:max-h-[90svh] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:pt-4"
        // En pantallas tactiles no enfocar el primer campo: abriria el teclado de golpe.
        onOpenAutoFocus={(e) => {
          if (window.matchMedia("(pointer: coarse)").matches) e.preventDefault()
        }}
        // Con la lista de marcas abierta, Escape cierra la lista y no el formulario.
        onEscapeKeyDown={(e) => {
          if (
            document.querySelector('[data-slot="combobox-content"][data-open]')
          )
            e.preventDefault()
        }}
      >
        {/* El contenido se monta al abrir: el formulario arranca siempre limpio. */}
        <ProductoForm
          producto={producto}
          guardar={guardar}
          onCerrar={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

function ProductoForm({
  producto,
  guardar,
  onCerrar,
}: {
  producto?: ProductoConMarca | null
  guardar: ReturnType<typeof useGuardarProducto>
  onCerrar: () => void
}) {
  const { data: marcas = [] } = useMarcas()
  const esTactil = useEsTactil()
  const [foto, setFoto] = React.useState<CambioFoto>({ tipo: "mantener" })
  const [errorFoto, setErrorFoto] = React.useState<string | null>(null)
  const [nuevaMarcaAbierta, setNuevaMarcaAbierta] = React.useState(false)

  const form = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquema),
    defaultValues: producto
      ? {
          nombre: producto.nombre,
          descripcion: producto.descripcion ?? "",
          marca_id: producto.marca_id,
          precio_compra: producto.precio_compra,
          precio_minorista: producto.precio_minorista,
          precio_mayorista: producto.precio_mayorista,
          stock: producto.stock,
          categoria: (valoresCategoria as readonly string[]).includes(
            producto.categoria ?? ""
          )
            ? (producto.categoria as (typeof valoresCategoria)[number])
            : null,
          tonos: [...(producto.tonos ?? [])]
            .sort((a, b) => a.orden - b.orden)
            .map((t) => ({ id: t.id, nombre: t.nombre, stock: t.stock })),
        }
      : vacio,
  })

  const tonosCampo = useFieldArray({
    control: form.control,
    name: "tonos",
    keyName: "clave",
  })
  const tonosActuales = useWatch({ control: form.control, name: "tonos" })
  const conTonos = tonosCampo.fields.length > 0
  const stockTonos = (tonosActuales ?? []).reduce(
    (s, t) => s + (t?.stock ?? 0),
    0
  )

  const [compra, minorista, mayorista] = useWatch({
    control: form.control,
    name: ["precio_compra", "precio_minorista", "precio_mayorista"],
  })
  const avisos: string[] = []
  if (compra !== null && minorista !== null && minorista < compra)
    avisos.push("El precio minorista es menor al de compra.")
  if (compra !== null && mayorista !== null && mayorista < compra)
    avisos.push("El precio mayorista es menor al de compra.")
  if (minorista !== null && mayorista !== null && mayorista > minorista)
    avisos.push("El precio mayorista es mayor al minorista.")

  const onSubmit = form.handleSubmit(async ({ tonos, ...datos }) => {
    try {
      await guardar.mutateAsync({
        id: producto?.id,
        datos,
        foto,
        fotoAnterior: producto?.foto_path,
        tonos,
        tonosAnteriores: producto?.tonos ?? [],
      })
      toast.success(producto ? "Producto actualizado" : "Producto creado")
      onCerrar()
    } catch (e) {
      toast.error(mensajeDeError(e))
    }
  })

  const { errors, isSubmitting } = form.formState

  return (
    <>
      <form onSubmit={onSubmit} noValidate>
        <DialogHeader>
          <DialogTitle>
            {producto ? "Editar producto" : "Nuevo producto"}
          </DialogTitle>
          <DialogDescription>
            Los precios se cargan en guaraníes, sin decimales.
          </DialogDescription>
        </DialogHeader>

        <FieldGroup className="py-4">
          <Field data-invalid={!!errors.nombre || undefined}>
            <FieldLabel htmlFor="producto-nombre">Nombre</FieldLabel>
            <Input
              id="producto-nombre"
              autoComplete="off"
              aria-invalid={!!errors.nombre}
              {...form.register("nombre")}
            />
            <FieldError errors={[errors.nombre]} />
          </Field>

          <Controller
            control={form.control}
            name="marca_id"
            render={({ field, fieldState }) => {
              const seleccionada =
                marcas.find((m) => m.id === field.value) ?? null
              return (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="producto-marca">Marca</FieldLabel>
                  <div className="flex gap-2">
                    {esTactil ? (
                      <NativeSelect
                        id="producto-marca"
                        className="flex-1"
                        aria-invalid={fieldState.invalid}
                        value={seleccionada?.id ?? ""}
                        onChange={(e) => field.onChange(Number(e.target.value))}
                        onBlur={field.onBlur}
                      >
                        <option value="" disabled>
                          Elegí una marca
                        </option>
                        {marcas.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.nombre}
                          </option>
                        ))}
                      </NativeSelect>
                    ) : (
                      <Combobox
                        items={marcas}
                        value={seleccionada}
                        onValueChange={(m) => field.onChange(m?.id ?? null)}
                        itemToStringLabel={(m) => m.nombre}
                        isItemEqualToValue={(a, b) => a.id === b.id}
                      >
                        <ComboboxInput
                          id="producto-marca"
                          className="flex-1"
                          placeholder="Buscar marca..."
                          aria-invalid={fieldState.invalid}
                          onBlur={field.onBlur}
                        />
                        <ComboboxContent>
                          <ComboboxEmpty>
                            No hay marcas con ese nombre.
                          </ComboboxEmpty>
                          <ComboboxList>
                            {(m: (typeof marcas)[number]) => (
                              <ComboboxItem key={m.id} value={m}>
                                {m.nombre}
                              </ComboboxItem>
                            )}
                          </ComboboxList>
                        </ComboboxContent>
                      </Combobox>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setNuevaMarcaAbierta(true)}
                    >
                      <PlusIcon data-icon="inline-start" />
                      Nueva
                    </Button>
                  </div>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )
            }}
          />

          <Controller
            control={form.control}
            name="categoria"
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="producto-categoria">Categoría</FieldLabel>
                {esTactil ? (
                  <NativeSelect
                    id="producto-categoria"
                    value={field.value ?? ""}
                    onChange={(e) => field.onChange(e.target.value || null)}
                    onBlur={field.onBlur}
                  >
                    <option value="">Sin categoría</option>
                    {categorias.map((c) => (
                      <option key={c.valor} value={c.valor}>
                        {c.nombre}
                      </option>
                    ))}
                  </NativeSelect>
                ) : (
                  <Select
                    value={field.value ?? "ninguna"}
                    onValueChange={(v) =>
                      field.onChange(v === "ninguna" ? null : v)
                    }
                  >
                    <SelectTrigger id="producto-categoria" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ninguna">Sin categoría</SelectItem>
                      {categorias.map((c) => (
                        <SelectItem key={c.valor} value={c.valor}>
                          <c.icono />
                          {c.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <FieldDescription>
                  Sirve para filtrar el catálogo por tipo de producto.
                </FieldDescription>
              </Field>
            )}
          />

          <Field data-invalid={!!errors.descripcion || undefined}>
            <FieldLabel htmlFor="producto-descripcion">Descripción</FieldLabel>
            <Textarea
              id="producto-descripcion"
              rows={3}
              aria-invalid={!!errors.descripcion}
              {...form.register("descripcion")}
            />
            <FieldError errors={[errors.descripcion]} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            {(
              [
                ["precio_compra", "Precio de compra"],
                ["precio_minorista", "Precio minorista"],
                ["precio_mayorista", "Precio mayorista"],
              ] as const
            ).map(([nombre, etiqueta]) => (
              <Controller
                key={nombre}
                control={form.control}
                name={nombre}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel htmlFor={`producto-${nombre}`}>
                      {etiqueta}
                    </FieldLabel>
                    <NumeroInput
                      id={`producto-${nombre}`}
                      prefijo="₲"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      aria-invalid={fieldState.invalid}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            ))}
          </div>

          {avisos.length > 0 && (
            <Alert>
              <TriangleAlertIcon />
              <AlertDescription>
                {avisos.join(" ")} Podés guardar igual si es correcto.
              </AlertDescription>
            </Alert>
          )}

          <Controller
            control={form.control}
            name="stock"
            render={({ field, fieldState }) => (
              <Field
                data-invalid={fieldState.invalid || undefined}
                className="sm:max-w-48"
              >
                <FieldLabel htmlFor="producto-stock">Stock</FieldLabel>
                <NumeroInput
                  id="producto-stock"
                  value={conTonos ? stockTonos : field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  disabled={conTonos}
                  aria-invalid={fieldState.invalid}
                />
                {conTonos ? (
                  <FieldDescription>
                    Suma del stock de los tonos.
                  </FieldDescription>
                ) : (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />

          <Field>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel>Tonos</FieldLabel>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  tonosCampo.append(
                    { nombre: "", stock: 0 },
                    { focusName: `tonos.${tonosCampo.fields.length}.nombre` }
                  )
                }
              >
                <PlusIcon data-icon="inline-start" />
                Agregar tono
              </Button>
            </div>
            {conTonos ? (
              <ul className="flex flex-col gap-2">
                {tonosCampo.fields.map((t, i) => {
                  const errNombre = errors.tonos?.[i]?.nombre
                  const errStock = errors.tonos?.[i]?.stock
                  return (
                    <li key={t.clave} className="flex flex-col gap-1">
                      <div className="flex items-start gap-2">
                        <Input
                          aria-label={`Nombre del tono ${i + 1}`}
                          placeholder="Ej. Nude, Rojo 05..."
                          autoComplete="off"
                          maxLength={60}
                          className="min-w-0 flex-1"
                          aria-invalid={!!errNombre}
                          {...form.register(`tonos.${i}.nombre`)}
                        />
                        <Controller
                          control={form.control}
                          name={`tonos.${i}.stock`}
                          render={({ field }) => (
                            <NumeroInput
                              aria-label={`Stock del tono ${i + 1}`}
                              placeholder="Stock"
                              classNameGrupo="w-24 shrink-0"
                              value={field.value}
                              onChange={field.onChange}
                              onBlur={field.onBlur}
                              aria-invalid={!!errStock}
                            />
                          )}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Quitar tono ${i + 1}`}
                          onClick={() => tonosCampo.remove(i)}
                        >
                          <Trash2Icon />
                        </Button>
                      </div>
                      {(errNombre || errStock) && (
                        <FieldError errors={[errNombre, errStock]} />
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <FieldDescription>
                Si el producto viene en varios tonos (colores), agregalos con su
                stock. Al vender vas a elegir el tono.
              </FieldDescription>
            )}
          </Field>

          <Field data-invalid={!!errorFoto || undefined}>
            <FieldLabel htmlFor="producto-foto">Foto</FieldLabel>
            <FotoInput
              id="producto-foto"
              urlActual={urlFoto(producto?.foto_path)}
              value={foto}
              onChange={(c) => {
                setErrorFoto(null)
                setFoto(c)
              }}
              onError={setErrorFoto}
            />
            {errorFoto ? (
              <FieldError>{errorFoto}</FieldError>
            ) : (
              <FieldDescription>
                JPG, PNG o WebP de hasta 4 MB. Se optimiza a 300 KB como máximo
                antes de guardarla.
              </FieldDescription>
            )}
          </Field>
        </FieldGroup>

        <DialogFooter className="sticky -bottom-4 flex-row bg-popover pb-[max(1rem,env(safe-area-inset-bottom))] *:flex-1 sm:bg-muted/50 sm:pb-4 sm:*:flex-none">
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={isSubmitting}>
              Cancelar
            </Button>
          </DialogClose>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Spinner data-icon="inline-start" />}
            Guardar
          </Button>
        </DialogFooter>
      </form>

      <MarcaFormDialog
        open={nuevaMarcaAbierta}
        onOpenChange={setNuevaMarcaAbierta}
        onGuardada={(m) =>
          form.setValue("marca_id", m.id, {
            shouldValidate: true,
            shouldDirty: true,
          })
        }
      />
    </>
  )
}
