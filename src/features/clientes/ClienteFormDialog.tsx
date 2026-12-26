import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import {
  dialogoPantallaCompleta,
  evitarFocoEnTactil,
  pieDialogoFijo,
} from "@/components/dialogo-movil"
import { useGuardarCliente } from "@/features/clientes/api"
import { mensajeDeError } from "@/lib/formato"
import type { Cliente } from "@/lib/supabase"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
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
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"

/** Texto opcional: vacio -> null */
const opcional = (max: number, mensaje = `Máximo ${max} caracteres`) =>
  z
    .string()
    .trim()
    .max(max, mensaje)
    .transform((v) => (v === "" ? null : v))

const esquema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Ingresá el nombre o razón social")
    .max(150, "Máximo 150 caracteres"),
  ruc_ci: opcional(20).refine(
    (v) => v === null || /^[0-9A-Za-z.\- ]+$/.test(v),
    "Solo números, letras y guion (ej. 80012345-6)"
  ),
  telefono: opcional(30),
  email: z
    .string()
    .trim()
    .max(150, "Máximo 150 caracteres")
    .refine(
      (v) => v === "" || z.email().safeParse(v).success,
      "Email no válido"
    )
    .transform((v) => (v === "" ? null : v)),
  direccion: opcional(300),
  notas: opcional(2000),
})
type Entrada = z.input<typeof esquema>
type Salida = z.output<typeof esquema>

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  cliente?: Cliente | null
  onGuardado?: (cliente: Cliente) => void
}

function valoresIniciales(c?: Cliente | null): Entrada {
  return {
    nombre: c?.nombre ?? "",
    ruc_ci: c?.ruc_ci ?? "",
    telefono: c?.telefono ?? "",
    email: c?.email ?? "",
    direccion: c?.direccion ?? "",
    notas: c?.notas ?? "",
  }
}

export function ClienteFormDialog({
  open,
  onOpenChange,
  cliente,
  onGuardado,
}: Props) {
  const guardar = useGuardarCliente()
  const form = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquema),
    defaultValues: valoresIniciales(cliente),
  })

  React.useEffect(() => {
    if (open) form.reset(valoresIniciales(cliente))
  }, [open, cliente, form])

  const onSubmit = form.handleSubmit(async (datos) => {
    try {
      const guardado = await guardar.mutateAsync({ id: cliente?.id, ...datos })
      toast.success(cliente ? "Cliente actualizado" : "Cliente creado")
      onGuardado?.(guardado)
      onOpenChange(false)
    } catch (e) {
      if ((e as { code?: string }).code === "23505") {
        form.setError("ruc_ci", {
          message: "Ya hay un cliente con ese RUC o CI",
        })
      } else {
        toast.error(mensajeDeError(e))
      }
    }
  })

  const { errors, isSubmitting } = form.formState

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(dialogoPantallaCompleta, "sm:max-w-lg")}
        onOpenAutoFocus={evitarFocoEnTactil}
      >
        <form
          onSubmit={(e) => {
            // Puede abrirse dentro de la pantalla de venta: que el submit no se propague.
            e.stopPropagation()
            onSubmit(e)
          }}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>
              {cliente ? "Editar cliente" : "Nuevo cliente"}
            </DialogTitle>
            <DialogDescription>
              Solo el nombre es obligatorio. El RUC o CI aparece en el
              comprobante.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="py-4">
            <Field data-invalid={!!errors.nombre || undefined}>
              <FieldLabel htmlFor="cliente-nombre">
                Nombre o razón social
              </FieldLabel>
              <Input
                id="cliente-nombre"
                autoComplete="off"
                aria-invalid={!!errors.nombre}
                {...form.register("nombre")}
              />
              <FieldError errors={[errors.nombre]} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.ruc_ci || undefined}>
                <FieldLabel htmlFor="cliente-ruc">RUC o CI</FieldLabel>
                <Input
                  id="cliente-ruc"
                  autoComplete="off"
                  placeholder="80012345-6"
                  aria-invalid={!!errors.ruc_ci}
                  {...form.register("ruc_ci")}
                />
                <FieldError errors={[errors.ruc_ci]} />
              </Field>
              <Field data-invalid={!!errors.telefono || undefined}>
                <FieldLabel htmlFor="cliente-telefono">Teléfono</FieldLabel>
                <Input
                  id="cliente-telefono"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  placeholder="0981 123 456"
                  aria-invalid={!!errors.telefono}
                  {...form.register("telefono")}
                />
                <FieldError errors={[errors.telefono]} />
              </Field>
            </div>

            <Field data-invalid={!!errors.email || undefined}>
              <FieldLabel htmlFor="cliente-email">Email</FieldLabel>
              <Input
                id="cliente-email"
                type="email"
                inputMode="email"
                autoCapitalize="none"
                autoComplete="off"
                aria-invalid={!!errors.email}
                {...form.register("email")}
              />
              <FieldError errors={[errors.email]} />
            </Field>

            <Field data-invalid={!!errors.direccion || undefined}>
              <FieldLabel htmlFor="cliente-direccion">Dirección</FieldLabel>
              <Input
                id="cliente-direccion"
                autoComplete="off"
                aria-invalid={!!errors.direccion}
                {...form.register("direccion")}
              />
              <FieldError errors={[errors.direccion]} />
            </Field>

            <Field data-invalid={!!errors.notas || undefined}>
              <FieldLabel htmlFor="cliente-notas">Notas</FieldLabel>
              <Textarea
                id="cliente-notas"
                rows={2}
                aria-invalid={!!errors.notas}
                {...form.register("notas")}
              />
              <FieldDescription>
                Solo se ven acá, no salen en el comprobante.
              </FieldDescription>
              <FieldError errors={[errors.notas]} />
            </Field>
          </FieldGroup>

          <DialogFooter className={pieDialogoFijo}>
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
      </DialogContent>
    </Dialog>
  )
}
