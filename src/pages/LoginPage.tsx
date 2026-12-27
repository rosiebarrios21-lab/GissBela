import * as React from "react"
import { Navigate, useLocation, useNavigate, type Location } from "react-router"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"

import { useAuth } from "@/auth/AuthProvider"
import { PantallaCargando } from "@/auth/RutaProtegida"
import { MarcaGissBela } from "@/components/MarcaGissBela"
import { supabase } from "@/lib/supabase"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { BotonInstalar } from "@/pwa/InstalarApp"

const esquema = z.object({
  email: z.email("Ingresá un email válido"),
  password: z.string().min(1, "Ingresá tu contraseña"),
})
type Datos = z.infer<typeof esquema>

function traducirErrorLogin(mensaje: string) {
  if (/invalid login credentials/i.test(mensaje))
    return "Email o contraseña incorrectos."
  if (/email not confirmed/i.test(mensaje))
    return "Tu email todavía no fue confirmado."
  if (/rate limit|too many/i.test(mensaje))
    return "Demasiados intentos. Esperá unos minutos y probá de nuevo."
  if (/failed to fetch/i.test(mensaje))
    return "No se pudo conectar con el servidor. Revisá tu conexión."
  return mensaje
}

export function LoginPage() {
  const { cargando, session } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = React.useState<string | null>(null)

  const form = useForm<Datos>({
    resolver: zodResolver(esquema),
    defaultValues: { email: "", password: "" },
  })

  const destino =
    (location.state as { desde?: Location } | null)?.desde?.pathname ??
    "/productos"

  if (cargando) return <PantallaCargando />
  if (session) return <Navigate to={destino} replace />

  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    if (error) {
      setError(traducirErrorLogin(error.message))
      return
    }
    navigate(destino, { replace: true })
  })

  const { errors, isSubmitting } = form.formState

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:gap-8 md:p-6">
      <MarcaGissBela />
      <Card className="w-full max-w-sm border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle>Iniciar sesión</CardTitle>
          <CardDescription>
            Ingresá con tu cuenta de administrador.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} noValidate>
            <FieldGroup>
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <Field data-invalid={!!errors.email || undefined}>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  enterKeyHint="next"
                  placeholder="nombre@ejemplo.com"
                  aria-invalid={!!errors.email}
                  autoFocus
                  {...form.register("email")}
                />
                <FieldError errors={[errors.email]} />
              </Field>
              <Field data-invalid={!!errors.password || undefined}>
                <FieldLabel htmlFor="password">Contraseña</FieldLabel>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={!!errors.password}
                  {...form.register("password")}
                />
                <FieldError errors={[errors.password]} />
              </Field>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Spinner data-icon="inline-start" />}
                Ingresar
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
      <BotonInstalar variant="ghost" />
    </div>
  )
}
