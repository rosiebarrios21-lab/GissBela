import * as React from "react"
import { Link, useNavigate } from "react-router"
import { toast } from "sonner"
import {
  MessageCircleIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ShoppingBagIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"

import { ConfirmarEliminacion } from "@/components/ConfirmarEliminacion"
import { CampoFiltro, PanelFiltros } from "@/components/PanelFiltros"
import {
  useClientes,
  useEliminarCliente,
  type ClienteConConteo,
} from "@/features/clientes/api"
import { ClienteFormDialog } from "@/features/clientes/ClienteFormDialog"
import { enlaceWhatsapp } from "@/features/clientes/whatsapp"
import { mensajeDeError } from "@/lib/formato"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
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

const FILTROS_CLIENTES = {
  orden: "nombre",
  ventas: "todos",
  telefono: "todos",
  ruc: "todos",
}

function normalizar(t: string) {
  return t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
}

function AccionesCliente({
  c,
  onEditar,
  onEliminar,
}: {
  c: ClienteConConteo
  onEditar: () => void
  onEliminar: () => void
}) {
  const navigate = useNavigate()
  const wa = enlaceWhatsapp(c.telefono)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Acciones de ${c.nombre}`}
        >
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuItem
            onSelect={() => navigate(`/ventas/nueva?cliente=${c.id}`)}
          >
            <ShoppingBagIcon />
            Nueva venta
          </DropdownMenuItem>
          {wa && (
            <DropdownMenuItem asChild>
              <a href={wa} target="_blank" rel="noreferrer">
                <MessageCircleIcon />
                WhatsApp
              </a>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={onEditar}>
            <PencilIcon />
            Editar
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive" onSelect={onEliminar}>
            <Trash2Icon />
            Eliminar
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function ClientesPage() {
  const { data: clientes = [], isPending, error } = useClientes()
  const eliminar = useEliminarCliente()
  const [busqueda, setBusqueda] = React.useState("")
  const [filtros, setFiltros] = React.useState(FILTROS_CLIENTES)
  const cambiar = (c: Partial<typeof FILTROS_CLIENTES>) =>
    setFiltros((f) => ({ ...f, ...c }))
  const activos =
    Number(filtros.ventas !== "todos") +
    Number(filtros.telefono !== "todos") +
    Number(filtros.ruc !== "todos")
  const [formAbierto, setFormAbierto] = React.useState(false)
  const [editando, setEditando] = React.useState<ClienteConConteo | null>(null)
  const [aEliminar, setAEliminar] = React.useState<ClienteConConteo | null>(
    null
  )

  const filtrados = React.useMemo(() => {
    const q = normalizar(busqueda.trim())
    const siNo = (f: string, tiene: boolean) =>
      f === "todos" || (f === "con") === tiene
    return clientes
      .filter(
        (c) =>
          (!q ||
            normalizar(
              [c.nombre, c.ruc_ci, c.telefono, c.email]
                .filter(Boolean)
                .join(" ")
            ).includes(q)) &&
          siNo(filtros.ventas, c.cantidad_ventas > 0) &&
          siNo(filtros.telefono, !!c.telefono?.trim()) &&
          siNo(filtros.ruc, !!c.ruc_ci?.trim())
      )
      .sort((a, b) =>
        filtros.orden === "ventas"
          ? b.cantidad_ventas - a.cantidad_ventas ||
            a.nombre.localeCompare(b.nombre, "es")
          : filtros.orden === "recientes"
            ? b.creado_en.localeCompare(a.creado_en)
            : a.nombre.localeCompare(b.nombre, "es")
      )
  }, [clientes, busqueda, filtros])

  function abrirNuevo() {
    setEditando(null)
    setFormAbierto(true)
  }
  function abrirEdicion(c: ClienteConConteo) {
    setEditando(c)
    setFormAbierto(true)
  }

  async function confirmarEliminar() {
    if (!aEliminar) return
    try {
      await eliminar.mutateAsync(aEliminar.id)
      toast.success("Cliente eliminado")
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
            placeholder="Buscar por nombre, RUC o teléfono..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            aria-label="Buscar cliente"
          />
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
        </InputGroup>
        <PanelFiltros
          activos={activos}
          onLimpiar={() =>
            cambiar({ ventas: "todos", telefono: "todos", ruc: "todos" })
          }
          className="shrink-0 md:mr-auto"
        >
          <CampoFiltro
            id="cli-orden"
            titulo="Ordenar por"
            valor={filtros.orden}
            onCambio={(v) => cambiar({ orden: v })}
            opciones={[
              { valor: "nombre", etiqueta: "Nombre (A–Z)" },
              { valor: "ventas", etiqueta: "Más compras" },
              { valor: "recientes", etiqueta: "Agregados recientemente" },
            ]}
          />
          <CampoFiltro
            id="cli-ventas"
            titulo="Compras"
            valor={filtros.ventas}
            onCambio={(v) => cambiar({ ventas: v })}
            opciones={[
              { valor: "todos", etiqueta: "Todos" },
              { valor: "con", etiqueta: "Con compras" },
              { valor: "sin", etiqueta: "Sin compras" },
            ]}
          />
          <CampoFiltro
            id="cli-telefono"
            titulo="Teléfono"
            valor={filtros.telefono}
            onCambio={(v) => cambiar({ telefono: v })}
            opciones={[
              { valor: "todos", etiqueta: "Todos" },
              { valor: "con", etiqueta: "Con teléfono" },
              { valor: "sin", etiqueta: "Sin teléfono" },
            ]}
          />
          <CampoFiltro
            id="cli-ruc"
            titulo="RUC / CI"
            valor={filtros.ruc}
            onCambio={(v) => cambiar({ ruc: v })}
            opciones={[
              { valor: "todos", etiqueta: "Todos" },
              { valor: "con", etiqueta: "Con RUC / CI" },
              { valor: "sin", etiqueta: "Sin RUC / CI" },
            ]}
          />
        </PanelFiltros>
        <Button onClick={abrirNuevo} className="hidden md:inline-flex">
          <PlusIcon data-icon="inline-start" />
          Nuevo cliente
        </Button>
      </div>

      <Button
        onClick={abrirNuevo}
        size="icon-lg"
        aria-label="Nuevo cliente"
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-full shadow-lg md:hidden"
      >
        <PlusIcon className="size-6" />
      </Button>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar los clientes</AlertTitle>
          <AlertDescription>{mensajeDeError(error)}</AlertDescription>
        </Alert>
      ) : isPending ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-16 w-full rounded-xl md:h-10 md:rounded-lg"
            />
          ))}
        </div>
      ) : clientes.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon />
            </EmptyMedia>
            <EmptyTitle>Todavía no hay clientes</EmptyTitle>
            <EmptyDescription>
              Podés guardarlos acá o directamente al hacer una venta. Las ventas
              también se pueden hacer sin nombre.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={abrirNuevo}>
              <PlusIcon data-icon="inline-start" />
              Nuevo cliente
            </Button>
          </EmptyContent>
        </Empty>
      ) : filtrados.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          {busqueda.trim()
            ? `Ningún cliente coincide con “${busqueda.trim()}”.`
            : "Ningún cliente coincide con los filtros."}
        </p>
      ) : (
        <>
          {/* Celular */}
          <ul className="flex flex-col gap-2 md:hidden">
            {filtrados.map((c) => (
              <li
                key={c.id}
                className="relative flex items-center gap-3 rounded-xl border bg-card p-3 active:bg-muted/60"
              >
                <button
                  type="button"
                  onClick={() => abrirEdicion(c)}
                  className="flex min-w-0 flex-1 flex-col gap-0.5 text-left after:absolute after:inset-0 after:rounded-xl"
                >
                  <span className="truncate font-medium">{c.nombre}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {[c.ruc_ci && `RUC/CI ${c.ruc_ci}`, c.telefono]
                      .filter(Boolean)
                      .join(" · ") || "Sin datos de contacto"}
                  </span>
                </button>
                <Badge variant="secondary" className="shrink-0">
                  {c.cantidad_ventas}{" "}
                  {c.cantidad_ventas === 1 ? "venta" : "ventas"}
                </Badge>
                <div className="relative z-10">
                  <AccionesCliente
                    c={c}
                    onEditar={() => abrirEdicion(c)}
                    onEliminar={() => setAEliminar(c)}
                  />
                </div>
              </li>
            ))}
          </ul>

          {/* Escritorio */}
          <div className="hidden rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>RUC / CI</TableHead>
                  <TableHead>Teléfono</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="text-right">Ventas</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtrados.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="max-w-64 truncate font-medium">
                      {c.nombre}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {c.ruc_ci ?? "—"}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {c.telefono ?? "—"}
                    </TableCell>
                    <TableCell className="max-w-56 truncate text-muted-foreground">
                      {c.email ?? "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.cantidad_ventas > 0 ? (
                        <Link
                          to={`/ventas?cliente=${c.id}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {c.cantidad_ventas}
                        </Link>
                      ) : (
                        0
                      )}
                    </TableCell>
                    <TableCell>
                      <AccionesCliente
                        c={c}
                        onEditar={() => abrirEdicion(c)}
                        onEliminar={() => setAEliminar(c)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <ClienteFormDialog
        open={formAbierto}
        onOpenChange={setFormAbierto}
        cliente={editando}
      />
      <ConfirmarEliminacion
        open={!!aEliminar}
        onOpenChange={(o) => !o && setAEliminar(null)}
        titulo="¿Eliminar cliente?"
        descripcion={
          <>
            Se va a eliminar <strong>{aEliminar?.nombre}</strong>.
            {aEliminar && aEliminar.cantidad_ventas > 0
              ? " Sus ventas se conservan con el nombre y RUC que tenían."
              : ""}{" "}
            Esta acción no se puede deshacer.
          </>
        }
        onConfirmar={confirmarEliminar}
      />
    </div>
  )
}
