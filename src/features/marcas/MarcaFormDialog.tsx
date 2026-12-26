import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { useGuardarMarca } from "@/features/marcas/api"
import { mensajeDeError } from "@/lib/formato"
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
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

const esquema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "Ingresá un nombre")
    .max(100, "Máximo 100 caracteres"),
})
type Datos = z.infer<typeof esquema>

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Si viene, se edita esa marca; si no, se crea una nueva. */
  marca?: { id: number; nombre: string } | null
  onGuardada?: (marca: { id: number; nombre: string }) => void
}

export function MarcaFormDialog({
  open,
  onOpenChange,
  marca,
  onGuardada,
}: Props) {
  const guardar = useGuardarMarca()
  const form = useForm<Datos>({
    resolver: zodResolver(esquema),
    defaultValues: { nombre: "" },
  })

  React.useEffect(() => {
    if (open) form.reset({ nombre: marca?.nombre ?? "" })
  }, [open, marca, form])

  const onSubmit = form.handleSubmit(async ({ nombre }) => {
    try {
      const guardada = await guardar.mutateAsync({ id: marca?.id, nombre })
      toast.success(marca ? "Marca actualizada" : "Marca creada")
      onGuardada?.(guardada)
      onOpenChange(false)
    } catch (e) {
      const err = e as { code?: string }
      if (err.code === "23505") {
        form.setError("nombre", {
          message: "Ya existe una marca con ese nombre",
        })
      } else {
        toast.error(mensajeDeError(e))
      }
    }
  })

  const error = form.formState.errors.nombre

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={(e) => {
            // Evita que el submit llegue al formulario de producto si este dialogo esta anidado.
            e.stopPropagation()
            onSubmit(e)
          }}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>{marca ? "Editar marca" : "Nueva marca"}</DialogTitle>
            <DialogDescription>
              El nombre no puede repetirse (sin importar mayúsculas).
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="py-4">
            <Field data-invalid={!!error || undefined}>
              <FieldLabel htmlFor="marca-nombre">Nombre</FieldLabel>
              <Input
                id="marca-nombre"
                autoFocus
                autoComplete="off"
                aria-invalid={!!error}
                {...form.register("nombre")}
              />
              <FieldError errors={[error]} />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && (
                <Spinner data-icon="inline-start" />
              )}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
