import { useSearchParams } from "react-router"
import { EyeIcon, PencilIcon } from "lucide-react"

import { BarraCompartirCatalogo } from "@/features/catalogo/CompartirCatalogo"
import { EditarCatalogo } from "@/features/catalogo/EditarCatalogo"
import { CatalogoPage } from "@/pages/CatalogoPage"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

type Modo = "vista" | "editar"

/** Seccion "Catalogo" del panel: vista previa + edicion + como compartirlo. */
export function CatalogoPanelPage() {
  const [params, setParams] = useSearchParams()
  const modo: Modo = params.get("modo") === "editar" ? "editar" : "vista"

  function cambiarModo(m: string) {
    setParams(
      (prev) => {
        const sig = new URLSearchParams(prev)
        if (m === "editar") sig.set("modo", "editar")
        else sig.delete("modo")
        sig.delete("p")
        return sig
      },
      { replace: true }
    )
  }

  return (
    <Tabs value={modo} onValueChange={cambiarModo} className="gap-4">
      <BarraCompartirCatalogo />
      <TabsList className="w-full sm:w-fit">
        <TabsTrigger value="vista" className="flex-1 sm:flex-none">
          <EyeIcon />
          Vista previa
        </TabsTrigger>
        <TabsTrigger value="editar" className="flex-1 sm:flex-none">
          <PencilIcon />
          Editar catálogo
        </TabsTrigger>
      </TabsList>
      <TabsContent value="vista">
        <CatalogoPage enPanel />
      </TabsContent>
      <TabsContent value="editar">
        <EditarCatalogo />
      </TabsContent>
    </Tabs>
  )
}
