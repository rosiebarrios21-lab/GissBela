import * as React from "react"
import { Link } from "react-router"
import { toast } from "sonner"
import {
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  TagsIcon,
  Trash2Icon,
} from "lucide-react"

import { ConfirmarEliminacion } from "@/components/ConfirmarEliminacion"
import { EncabezadoOrdenable } from "@/components/EncabezadoOrdenable"
import { CampoFiltro, PanelFiltros } from "@/components/PanelFiltros"
import {
  useEliminarMarca,
  useMarcas,
  type MarcaConConteo,
} from "@/features/marcas/api"
import { MarcaFormDialog } from "@/features/marcas/MarcaFormDialog"
import { formatoFecha, mensajeDeError } from "@/lib/formato"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

type OrdenMarca = "nombre" | "cantidad_productos" | "actualizado_en"

export function MarcasPage() {
  const { data: marcas, isPending, error } = useMarcas()
  const eliminar = useEliminarMarca()
  const [busqueda, setBusqueda] = React.useState("")
  const [productos, setProductos] = React.useState("todos")
  const [formAbierto, setFormAbierto] = React.useState(false)
  const [editando, setEditando] = React.useState<MarcaConConteo | null>(null)
  const [aEliminar, setAEliminar] = React.useState<MarcaConConteo | null>(null)

  const [orden, setOrden] = React.useState<{
    columna: OrdenMarca
    asc: boolean
  }>({
    columna: "nombre",
    asc: true,
  })

  function ordenarPor(columna: OrdenMarca) {
    setOrden((o) =>
      o.columna === columna
        ? { columna, asc: !o.asc }
        : { columna, asc: columna === "nombre" }
    )
  }

  const filtradas = React.useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const signo = orden.asc ? 1 : -1
    return (marcas ?? [])
      .filter(
        (m) =>
          m.nombre.toLowerCase().includes(q) &&
          (productos === "todos" ||
            (productos === "con") === m.cantidad_productos > 0)
      )
      .sort((a, b) => {
        const r =
          orden.columna === "cantidad_productos"
            ? a.cantidad_productos - b.cantidad_productos
            : orden.columna === "actualizado_en"
              ? a.actualizado_en.localeCompare(b.actualizado_en)
              : 0
        return (
          signo * r ||
          a.nombre.localeCompare(b.nombre, "es") *
            (orden.columna === "nombre" ? signo : 1)
        )
      })
  }, [marcas, busqueda, orden, productos])

  function abrirNueva() {
    setEditando(null)
    setFormAbierto(true)
  }

  function abrirEdicion(m: MarcaConConteo) {
    setEditando(m)
    setFormAbierto(true)
  }

  async function confirmarEliminar() {
    if (!aEliminar) return
    try {
      await eliminar.mutateAsync(aEliminar.id)
      toast.success("Marca eliminada")
    } catch (e) {
      toast.error(mensajeDeError(e))
      throw e
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <InputGroup className="md:max-w-xs">
          <InputGroupInput
            type="search"
            enterKeyHint="search"
            placeholder="Buscar marca..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            aria-label="Buscar marca"
          />
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
        </InputGroup>
        <PanelFiltros
          activos={Number(productos !== "todos")}
          onLimpiar={() => setProductos("todos")}
          className="shrink-0 md:mr-auto"
        >
          <CampoFiltro
            id="marca-orden"
            titulo="Ordenar por"
            valor={`${orden.columna}:${orden.asc ? "asc" : "desc"}`}
            onCambio={(v) => {
              const [columna, dir] = v.split(":")
              setOrden({ columna: columna as OrdenMarca, asc: dir === "asc" })
            }}
            opciones={[
              { valor: "nombre:asc", etiqueta: "Nombre (A–Z)" },
              { valor: "nombre:desc", etiqueta: "Nombre (Z–A)" },
              { valor: "cantidad_productos:desc", etiqueta: "Más productos" },
              { valor: "cantidad_productos:asc", etiqueta: "Menos productos" },
              {
                valor: "actualizado_en:desc",
                etiqueta: "Modificadas recientemente",
              },
            ]}
          />
          <CampoFiltro
            id="marca-productos"
            titulo="Productos"
            valor={productos}
            onCambio={setProductos}
            opciones={[
              { valor: "todos", etiqueta: "Todas" },
              { valor: "con", etiqueta: "Con productos" },
              { valor: "sin", etiqueta: "Sin productos" },
            ]}
          />
        </PanelFiltros>
        <Button onClick={abrirNueva} className="hidden md:inline-flex">
          <PlusIcon data-icon="inline-start" />
          Nueva marca
        </Button>
      </div>

      {/* Celular: boton flotante para crear, sobre la navegacion inferior */}
      <Button
        onClick={abrirNueva}
        size="icon-lg"
        aria-label="Nueva marca"
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-full shadow-lg md:hidden"
      >
        <PlusIcon className="size-6" />
      </Button>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar las marcas</AlertTitle>
          <AlertDescription>{mensajeDeError(error)}</AlertDescription>
        </Alert>
      ) : isPending ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : marcas.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TagsIcon />
            </EmptyMedia>
            <EmptyTitle>Todavía no hay marcas</EmptyTitle>
            <EmptyDescription>
              Creá la primera marca para poder cargar productos.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={abrirNueva}>
              <PlusIcon data-icon="inline-start" />
              Nueva marca
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <EncabezadoOrdenable
                  columna="nombre"
                  etiqueta="Nombre"
                  ordenActual={orden.columna}
                  asc={orden.asc}
                  onOrdenar={ordenarPor}
                />
                <EncabezadoOrdenable
                  columna="cantidad_productos"
                  etiqueta="Productos"
                  alineacion="derecha"
                  ordenActual={orden.columna}
                  asc={orden.asc}
                  onOrdenar={ordenarPor}
                />
                <EncabezadoOrdenable
                  columna="actualizado_en"
                  etiqueta="Última modificación"
                  className="hidden md:table-cell"
                  ordenActual={orden.columna}
                  asc={orden.asc}
                  onOrdenar={ordenarPor}
                />
                <TableHead className="w-12">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtradas.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="h-24 text-center text-muted-foreground"
                  >
                    {busqueda.trim()
                      ? `Ninguna marca coincide con “${busqueda.trim()}”.`
                      : "Ninguna marca coincide con los filtros."}
                  </TableCell>
                </TableRow>
              ) : (
                filtradas.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="py-3 font-medium md:py-2">
                      {m.nombre}
                    </TableCell>
                    <TableCell className="text-right">
                      {m.cantidad_productos > 0 ? (
                        <Link
                          to={`/productos?marcas=${m.id}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {m.cantidad_productos}
                        </Link>
                      ) : (
                        <Badge variant="outline">0</Badge>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {formatoFecha(m.actualizado_en)}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Acciones de ${m.nombre}`}
                          >
                            <MoreHorizontalIcon />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuGroup>
                            <DropdownMenuItem onSelect={() => abrirEdicion(m)}>
                              <PencilIcon />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              disabled={m.cantidad_productos > 0}
                              onSelect={() => setAEliminar(m)}
                            >
                              <Trash2Icon />
                              {m.cantidad_productos > 0
                                ? "Tiene productos"
                                : "Eliminar"}
                            </DropdownMenuItem>
                          </DropdownMenuGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <MarcaFormDialog
        open={formAbierto}
        onOpenChange={setFormAbierto}
        marca={editando}
      />
      <ConfirmarEliminacion
        open={!!aEliminar}
        onOpenChange={(o) => !o && setAEliminar(null)}
        titulo="¿Eliminar marca?"
        descripcion={
          <>
            Se va a eliminar <strong>{aEliminar?.nombre}</strong>. Esta acción
            no se puede deshacer.
          </>
        }
        onConfirmar={confirmarEliminar}
      />
    </div>
  )
}
