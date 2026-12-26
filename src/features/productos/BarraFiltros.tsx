import * as React from "react"
import {
  ChevronDownIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  TagsIcon,
  XIcon,
} from "lucide-react"

import type { MarcaConConteo } from "@/features/marcas/api"
import {
  MARGEN_BAJO_PCT,
  STOCK_BAJO,
  type FiltroFoto,
  type FiltroMargen,
  type FiltroSiNo,
  type FiltroStock,
  type FiltrosProductos,
} from "@/features/productos/api"
import { NumeroInput } from "@/features/productos/NumeroInput"
import { categorias } from "@/features/productos/categorias"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { useIsMobile } from "@/hooks/use-mobile"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

type Cambiar = (cambios: Record<string, string | number | null>) => void

function useDebounce<T>(valor: T, ms = 350) {
  const [v, setV] = React.useState(valor)
  React.useEffect(() => {
    const t = setTimeout(() => setV(valor), ms)
    return () => clearTimeout(t)
  }, [valor, ms])
  return v
}

/** Grupo de opciones de una sola eleccion (Todos / ...). */
function Opciones<T extends string>({
  id,
  titulo,
  valor,
  opciones,
  onCambio,
}: {
  id: string
  titulo: string
  valor: T
  opciones: { valor: T; etiqueta: string }[]
  onCambio: (v: T) => void
}) {
  return (
    <Field>
      <FieldTitle id={id}>{titulo}</FieldTitle>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        spacing={1}
        aria-labelledby={id}
        value={valor}
        onValueChange={(v) => onCambio((v || "todos") as T)}
        className="flex-wrap"
      >
        {opciones.map((o) => (
          <ToggleGroupItem key={o.valor} value={o.valor}>
            {o.etiqueta}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  )
}

function RangoPrecio({
  filtros,
  cambiar,
}: {
  filtros: FiltrosProductos
  cambiar: Cambiar
}) {
  const [min, setMin] = React.useState(filtros.precioMin)
  const [max, setMax] = React.useState(filtros.precioMax)
  // Si la URL cambia desde afuera (por ejemplo "Limpiar filtros"), actualizar los campos.
  const [urlPrevia, setUrlPrevia] = React.useState([
    filtros.precioMin,
    filtros.precioMax,
  ])
  if (
    urlPrevia[0] !== filtros.precioMin ||
    urlPrevia[1] !== filtros.precioMax
  ) {
    setUrlPrevia([filtros.precioMin, filtros.precioMax])
    setMin(filtros.precioMin)
    setMax(filtros.precioMax)
  }
  const minD = useDebounce(min)
  const maxD = useDebounce(max)

  React.useEffect(() => {
    if (minD !== filtros.precioMin || maxD !== filtros.precioMax)
      cambiar({ pmin: minD, pmax: maxD })
    // Solo reacciona a lo que escribe el usuario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minD, maxD])

  return (
    <Field>
      <FieldTitle>Precio minorista</FieldTitle>
      <div className="grid grid-cols-2 gap-2">
        <Field>
          <FieldLabel htmlFor="filtro-pmin" className="sr-only">
            Desde
          </FieldLabel>
          <NumeroInput
            id="filtro-pmin"
            prefijo="₲"
            placeholder="Desde"
            value={min}
            onChange={setMin}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="filtro-pmax" className="sr-only">
            Hasta
          </FieldLabel>
          <NumeroInput
            id="filtro-pmax"
            prefijo="₲"
            placeholder="Hasta"
            value={max}
            onChange={setMax}
          />
        </Field>
      </div>
    </Field>
  )
}

/** Stock, margen, foto y precio: el mismo contenido en el popover (escritorio) y en el panel inferior (celular). */
function CamposFiltros({
  filtros,
  cambiar,
}: {
  filtros: FiltrosProductos
  cambiar: Cambiar
}) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor="filtro-categoria">Categoría</FieldLabel>
        <Select
          value={filtros.categoria}
          onValueChange={(v) => cambiar({ categoria: v })}
        >
          <SelectTrigger id="filtro-categoria" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="todos">Todas</SelectItem>
              {categorias.map((c) => (
                <SelectItem key={c.valor} value={c.valor}>
                  <c.icono />
                  {c.nombre}
                </SelectItem>
              ))}
              <SelectItem value="ninguna">Sin categoría</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </Field>
      <Opciones<FiltroStock>
        id="filtro-stock"
        titulo="Stock"
        valor={filtros.stock}
        onCambio={(v) => cambiar({ stock: v })}
        opciones={[
          { valor: "todos", etiqueta: "Todos" },
          { valor: "con", etiqueta: "Con stock" },
          { valor: "bajo", etiqueta: `Bajo (≤ ${STOCK_BAJO})` },
          { valor: "sin", etiqueta: "Sin stock" },
        ]}
      />
      <Opciones<FiltroMargen>
        id="filtro-margen"
        titulo="Margen"
        valor={filtros.margen}
        onCambio={(v) => cambiar({ margen: v })}
        opciones={[
          { valor: "todos", etiqueta: "Todos" },
          { valor: "bajo", etiqueta: `Menor a ${MARGEN_BAJO_PCT}%` },
          { valor: "perdida", etiqueta: "Venta bajo costo" },
        ]}
      />
      <Opciones<FiltroFoto>
        id="filtro-foto"
        titulo="Foto"
        valor={filtros.foto}
        onCambio={(v) => cambiar({ foto: v })}
        opciones={[
          { valor: "todos", etiqueta: "Todos" },
          { valor: "con", etiqueta: "Con foto" },
          { valor: "sin", etiqueta: "Sin foto" },
        ]}
      />
      <Opciones<FiltroSiNo>
        id="filtro-descripcion"
        titulo="Descripción"
        valor={filtros.descripcion}
        onCambio={(v) => cambiar({ desc: v })}
        opciones={[
          { valor: "todos", etiqueta: "Todos" },
          { valor: "con", etiqueta: "Con descripción" },
          { valor: "sin", etiqueta: "Sin descripción" },
        ]}
      />
      <Opciones<FiltroSiNo>
        id="filtro-tonos"
        titulo="Tonos"
        valor={filtros.tonos}
        onCambio={(v) => cambiar({ tonos: v })}
        opciones={[
          { valor: "todos", etiqueta: "Todos" },
          { valor: "con", etiqueta: "Con tonos" },
          { valor: "sin", etiqueta: "Sin tonos" },
        ]}
      />
      <RangoPrecio filtros={filtros} cambiar={cambiar} />
    </>
  )
}

/** En celular no hay encabezados de tabla: el orden se elige en una lista. */
const opcionesOrden: { valor: string; etiqueta: string }[] = [
  { valor: "creado_en:desc", etiqueta: "Más recientes" },
  { valor: "creado_en:asc", etiqueta: "Más antiguos" },
  { valor: "nombre:asc", etiqueta: "Nombre (A–Z)" },
  { valor: "nombre:desc", etiqueta: "Nombre (Z–A)" },
  { valor: "marca:asc", etiqueta: "Marca (A–Z)" },
  {
    valor: "precio_minorista:asc",
    etiqueta: "Precio minorista: menor a mayor",
  },
  {
    valor: "precio_minorista:desc",
    etiqueta: "Precio minorista: mayor a menor",
  },
  {
    valor: "precio_mayorista:asc",
    etiqueta: "Precio mayorista: menor a mayor",
  },
  {
    valor: "precio_mayorista:desc",
    etiqueta: "Precio mayorista: mayor a menor",
  },
  { valor: "precio_compra:asc", etiqueta: "Precio de compra: menor a mayor" },
  { valor: "precio_compra:desc", etiqueta: "Precio de compra: mayor a menor" },
  { valor: "margen_minorista_pct:desc", etiqueta: "Margen: mayor a menor" },
  { valor: "margen_minorista_pct:asc", etiqueta: "Margen: menor a mayor" },
  { valor: "stock:asc", etiqueta: "Stock: menor a mayor" },
  { valor: "stock:desc", etiqueta: "Stock: mayor a menor" },
]

type Props = {
  filtros: FiltrosProductos
  cambiar: Cambiar
  marcas: MarcaConConteo[]
  cantidadFiltrosPanel: number
  hayFiltros: boolean
  limpiar: () => void
  total: number
}

export function BarraFiltros({
  filtros,
  cambiar,
  marcas,
  cantidadFiltrosPanel,
  hayFiltros,
  limpiar,
  total,
}: Props) {
  const esMovil = useIsMobile()

  // Busqueda: estado local con debounce; si la URL cambia desde afuera (Limpiar), se sincroniza.
  const [texto, setTexto] = React.useState(filtros.busqueda)
  const [busquedaUrl, setBusquedaUrl] = React.useState(filtros.busqueda)
  if (busquedaUrl !== filtros.busqueda) {
    setBusquedaUrl(filtros.busqueda)
    setTexto(filtros.busqueda)
  }
  const textoD = useDebounce(texto, 300)
  React.useEffect(() => {
    if (textoD.trim() !== filtros.busqueda) cambiar({ q: textoD.trim() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textoD])

  const seleccionadas = new Set(filtros.marcas)
  function alternarMarca(id: number) {
    const sig = new Set(seleccionadas)
    if (sig.has(id)) sig.delete(id)
    else sig.add(id)
    cambiar({ marcas: [...sig].join(",") || null })
  }
  const etiquetaMarcas =
    filtros.marcas.length === 0
      ? "Todas las marcas"
      : filtros.marcas.length === 1
        ? (marcas.find((m) => m.id === filtros.marcas[0])?.nombre ?? "1 marca")
        : `${filtros.marcas.length} marcas`

  const buscador = (
    <InputGroup className="flex-1 md:w-64 md:flex-none">
      <InputGroupInput
        type="search"
        enterKeyHint="search"
        placeholder="Buscar producto..."
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        aria-label="Buscar por nombre o descripción"
      />
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
    </InputGroup>
  )

  // ------------------------------------------------------------------ celular
  if (esMovil) {
    const activos = cantidadFiltrosPanel + Number(filtros.marcas.length > 0)
    return (
      <div className="flex w-full items-center gap-2">
        {buscador}
        <Sheet>
          <SheetTrigger asChild>
            <Button
              variant="outline"
              className="relative shrink-0"
              aria-label="Filtros y orden"
            >
              <SlidersHorizontalIcon data-icon="inline-start" />
              Filtros
              {activos > 0 && <Badge className="ml-1">{activos}</Badge>}
            </Button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="max-h-[90dvh] gap-0 rounded-t-2xl"
          >
            <div
              aria-hidden
              className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-muted"
            />
            <SheetHeader>
              <SheetTitle>Filtros y orden</SheetTitle>
              <SheetDescription>Se aplican al instante.</SheetDescription>
            </SheetHeader>
            <div className="overflow-y-auto px-4 pb-4">
              <FieldGroup className="gap-5">
                <Field>
                  <FieldLabel htmlFor="orden-movil">Ordenar por</FieldLabel>
                  <Select
                    value={`${filtros.orden}:${filtros.asc ? "asc" : "desc"}`}
                    onValueChange={(v) => {
                      const [orden, dir] = v.split(":")
                      cambiar(
                        orden === "creado_en" && dir === "desc"
                          ? { orden: null, dir: null }
                          : { orden, dir }
                      )
                    }}
                  >
                    <SelectTrigger id="orden-movil" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {opcionesOrden.map((o) => (
                          <SelectItem key={o.valor} value={o.valor}>
                            {o.etiqueta}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldTitle id="filtro-marcas">Marcas</FieldTitle>
                  <ToggleGroup
                    type="multiple"
                    variant="outline"
                    size="sm"
                    spacing={1}
                    aria-labelledby="filtro-marcas"
                    value={filtros.marcas.map(String)}
                    onValueChange={(v) =>
                      cambiar({ marcas: v.join(",") || null })
                    }
                    className="flex-wrap"
                  >
                    {marcas.map((m) => (
                      <ToggleGroupItem key={m.id} value={String(m.id)}>
                        {m.nombre}
                        <span className="text-muted-foreground tabular-nums">
                          {m.cantidad_productos}
                        </span>
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Field>
                <CamposFiltros filtros={filtros} cambiar={cambiar} />
              </FieldGroup>
            </div>
            <SheetFooter className="flex-row border-t pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Button
                variant="outline"
                className="flex-1"
                onClick={limpiar}
                disabled={!hayFiltros}
              >
                Limpiar
              </Button>
              <SheetClose asChild>
                <Button className="flex-1">
                  Ver {total} {total === 1 ? "producto" : "productos"}
                </Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </div>
    )
  }

  // ---------------------------------------------------------------- escritorio
  return (
    <div className="flex flex-wrap items-center gap-2">
      {buscador}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="w-48 justify-between">
            <span className="flex min-w-0 items-center gap-2">
              <TagsIcon data-icon="inline-start" />
              <span className="truncate">{etiquetaMarcas}</span>
            </span>
            <ChevronDownIcon data-icon="inline-end" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-80 w-60 overflow-y-auto"
        >
          <DropdownMenuLabel>Filtrar por marca</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {marcas.map((m) => (
              <DropdownMenuCheckboxItem
                key={m.id}
                checked={seleccionadas.has(m.id)}
                onCheckedChange={() => alternarMarca(m.id)}
                onSelect={(e) => e.preventDefault()}
              >
                <span className="flex-1 truncate">{m.nombre}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {m.cantidad_productos}
                </span>
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
          {filtros.marcas.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={() => cambiar({ marcas: null })}>
                  <XIcon />
                  Quitar selección
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline">
            <SlidersHorizontalIcon data-icon="inline-start" />
            Filtros
            {cantidadFiltrosPanel > 0 && (
              <Badge className="ml-1">{cantidadFiltrosPanel}</Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80">
          <PopoverHeader>
            <PopoverTitle>Filtros</PopoverTitle>
            <PopoverDescription>Se aplican al instante.</PopoverDescription>
          </PopoverHeader>
          <Separator className="my-3" />
          <FieldGroup className="gap-4">
            <CamposFiltros filtros={filtros} cambiar={cambiar} />
          </FieldGroup>
        </PopoverContent>
      </Popover>

      {hayFiltros && (
        <Button variant="ghost" onClick={limpiar}>
          <XIcon data-icon="inline-start" />
          Limpiar filtros
        </Button>
      )}
    </div>
  )
}
