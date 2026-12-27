import * as React from "react"
import { NavLink, Outlet, useLocation } from "react-router"
import {
  ChartColumnIcon,
  ChevronsUpDownIcon,
  DownloadIcon,
  LogOutIcon,
  MoonIcon,
  PackageIcon,
  SunIcon,
  ReceiptTextIcon,
  StoreIcon,
  TagsIcon,
  UsersIcon,
} from "lucide-react"

import { useAuth } from "@/auth/AuthProvider"
import { MarcaGissBela } from "@/components/MarcaGissBela"
import { useTheme } from "@/components/theme-provider"
import { BotonInstalar, useInstalarApp } from "@/pwa/InstalarApp"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"

const navegacion = [
  { titulo: "Ventas", ruta: "/ventas", icono: ReceiptTextIcon },
  { titulo: "Reportes", ruta: "/reportes", icono: ChartColumnIcon },
  { titulo: "Productos", ruta: "/productos", icono: PackageIcon },
  { titulo: "Catálogo", ruta: "/ver-catalogo", icono: StoreIcon },
  { titulo: "Clientes", ruta: "/clientes", icono: UsersIcon },
  { titulo: "Marcas", ruta: "/marcas", icono: TagsIcon },
]

function useDatosUsuario() {
  const { session, cerrarSesion } = useAuth()
  const { theme, setTheme } = useTheme()
  const email = session?.user.email ?? ""
  const oscuro =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)
  return { email, oscuro, setTheme, cerrarSesion }
}

function OpcionesUsuario() {
  const { email, oscuro, setTheme, cerrarSesion } = useDatosUsuario()
  const app = useInstalarApp()
  return (
    <>
      <DropdownMenuLabel className="truncate">{email}</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem onSelect={() => setTheme(oscuro ? "light" : "dark")}>
          {oscuro ? <SunIcon /> : <MoonIcon />}
          {oscuro ? "Tema claro" : "Tema oscuro"}
        </DropdownMenuItem>
        {app.visible && (
          <DropdownMenuItem onSelect={() => void app.instalar()}>
            <DownloadIcon />
            Instalar app
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={cerrarSesion}>
          <LogOutIcon />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  )
}

/** Avatar con el menu de usuario, para la barra superior en celulares. */
function MenuUsuarioMovil() {
  const { email } = useDatosUsuario()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label="Menú de usuario"
        >
          <Avatar className="size-8">
            <AvatarFallback>{email.slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <OpcionesUsuario />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function MenuUsuario() {
  const { email } = useDatosUsuario()
  const { isMobile } = useSidebar()

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg">
              <Avatar className="size-8">
                <AvatarFallback>
                  {email.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">Administrador</span>
                <span className="truncate text-xs text-muted-foreground">
                  {email}
                </span>
              </div>
              <ChevronsUpDownIcon className="ml-auto" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={isMobile ? "bottom" : "right"}
            align="end"
            className="min-w-56"
          >
            <OpcionesUsuario />
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

function ItemsNavegacion() {
  const location = useLocation()
  const { setOpenMobile } = useSidebar()
  return (
    <SidebarMenu>
      {navegacion.map((item) => (
        <SidebarMenuItem key={item.ruta}>
          <SidebarMenuButton
            asChild
            isActive={location.pathname.startsWith(item.ruta)}
            tooltip={item.titulo}
          >
            <NavLink to={item.ruta} onClick={() => setOpenMobile(false)}>
              <item.icono />
              <span>{item.titulo}</span>
            </NavLink>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  )
}

/** Navegacion inferior estilo app, solo en celulares. */
function NavegacionInferior() {
  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-safe backdrop-blur supports-backdrop-filter:bg-background/80 md:hidden"
    >
      <ul className="grid grid-cols-6">
        {navegacion.map((item) => (
          <li key={item.ruta}>
            <NavLink
              to={item.ruta}
              className={({ isActive }) =>
                cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium text-muted-foreground transition-colors",
                  isActive && "text-primary"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                      isActive && "bg-primary/10"
                    )}
                  >
                    <item.icono className="size-5" />
                  </span>
                  {item.titulo}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function AppLayout() {
  const location = useLocation()
  const actual = navegacion.find((n) => location.pathname.startsWith(n.ruta))
  const titulo =
    location.pathname === "/ventas/nueva" ? "Nueva venta" : actual?.titulo

  // El index.html trae el titulo del catalogo (para la vista previa del enlace)
  React.useEffect(() => {
    document.title = titulo
      ? `${titulo} · GissBela`
      : "GissBela · Administración"
  }, [titulo])

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                asChild
                className="h-16 hover:bg-transparent active:bg-transparent"
              >
                <NavLink to="/productos" aria-label="GissBela, ir a productos">
                  <MarcaGissBela variante="horizontal" />
                </NavLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <ItemsNavegacion />
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <MenuUsuario />
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-30 border-b bg-background/95 pt-safe backdrop-blur supports-backdrop-filter:bg-background/80">
          <div className="flex h-14 items-center gap-2 px-4">
            {/* Celular: logo; escritorio: boton para plegar el menu lateral */}
            <img
              src="/logo-labios.png"
              alt=""
              className="size-8 object-contain md:hidden"
            />
            <SidebarTrigger className="-ml-1 hidden md:inline-flex" />
            <Separator
              orientation="vertical"
              className="mr-2 hidden data-[orientation=vertical]:h-4 md:block"
            />
            <h1 className="font-heading text-lg font-semibold tracking-wide md:text-base">
              {titulo}
            </h1>
            <div className="ml-auto flex items-center gap-2">
              <BotonInstalar />
              <div className="md:hidden">
                <MenuUsuarioMovil />
              </div>
            </div>
          </div>
        </header>
        <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 pb-[calc(5rem+env(safe-area-inset-bottom))] md:p-6">
          <Outlet />
        </main>
        <NavegacionInferior />
      </SidebarInset>
    </SidebarProvider>
  )
}
