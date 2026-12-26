import { CopyIcon, ExternalLinkIcon, Share2Icon, StoreIcon } from "lucide-react"
import { toast } from "sonner"

import { enlaceCatalogo } from "@/features/catalogo/api"
import { negocio } from "@/features/ventas/negocio"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

function useEnlaceCatalogo() {
  const url = enlaceCatalogo()
  const puedeCompartir = typeof navigator.share === "function"

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Enlace del catálogo copiado")
    } catch {
      toast.error("No se pudo copiar. El enlace es: " + url)
    }
  }

  async function compartir() {
    try {
      await navigator.share({
        title: `Catálogo ${negocio.nombre}`,
        text: `Mirá el catálogo de ${negocio.nombre}:`,
        url,
      })
    } catch (e) {
      if ((e as Error).name !== "AbortError") copiar()
    }
  }

  return { url, puedeCompartir, copiar, compartir }
}

/** Barra de la seccion Catalogo del panel: compartir, copiar o abrir el enlace publico. */
export function BarraCompartirCatalogo() {
  const { url, puedeCompartir, copiar, compartir } = useEnlaceCatalogo()
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-heading font-semibold">
          Así ven tus clientes el catálogo
        </p>
        <p className="truncate text-sm text-muted-foreground">{url}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {puedeCompartir && (
          <Button onClick={compartir}>
            <Share2Icon data-icon="inline-start" />
            Compartir
          </Button>
        )}
        <Button
          variant={puedeCompartir ? "outline" : "default"}
          onClick={copiar}
        >
          <CopyIcon data-icon="inline-start" />
          Copiar enlace
        </Button>
        <Button variant="outline" asChild>
          <a href={url} target="_blank" rel="noreferrer">
            <ExternalLinkIcon data-icon="inline-start" />
            Abrir
          </a>
        </Button>
      </div>
    </div>
  )
}

/** Boton compacto (menu) para abrir, copiar o compartir el enlace del catalogo publico. */
export function CompartirCatalogo() {
  const { url, puedeCompartir, copiar, compartir } = useEnlaceCatalogo()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" aria-label="Catálogo para clientes">
          <StoreIcon data-icon="inline-start" />
          <span className="hidden sm:inline">Catálogo</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Catálogo para clientes</DropdownMenuLabel>
        <DropdownMenuGroup>
          {puedeCompartir && (
            <DropdownMenuItem onSelect={compartir}>
              <Share2Icon />
              Compartir enlace
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={copiar}>
            <CopyIcon />
            Copiar enlace
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href={url} target="_blank" rel="noreferrer">
            <ExternalLinkIcon />
            Ver catálogo
          </a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
