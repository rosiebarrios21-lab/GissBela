import * as React from "react"
import {
  MinusIcon,
  PlusIcon,
  SendIcon,
  ShoppingCartIcon,
  Trash2Icon,
} from "lucide-react"

import { enlaceWhatsapp } from "@/features/clientes/whatsapp"
import { mensajePedido, type usePedido } from "@/features/catalogo/usePedido"
import { formatoGs } from "@/lib/formato"
import { urlFoto } from "@/lib/supabase"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

type Pedido = ReturnType<typeof usePedido>

/** Carrito de compra del catalogo: boton flotante "Ver carrito" + panel con el detalle y el envio por WhatsApp. */
export function CarritoCatalogo({
  pedido,
  whatsapp,
  enPanel,
}: {
  pedido: Pedido
  whatsapp: string
  enPanel?: boolean
}) {
  const [abierta, setAbierta] = React.useState(false)
  const [nombre, setNombre] = React.useState("")
  const { items, unidades, total } = pedido

  const enlace = enlaceWhatsapp(whatsapp, mensajePedido(items, total, nombre))

  return (
    <>
      {unidades > 0 && (
        <button
          type="button"
          onClick={() => setAbierta(true)}
          className={cn(
            "fixed inset-x-4 z-30 mx-auto flex h-14 max-w-md items-center gap-3 rounded-full bg-primary pr-5 pl-2 text-primary-foreground shadow-xl transition-transform hover:scale-[1.02] active:scale-[0.99]",
            enPanel
              ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-6"
              : "bottom-[calc(1rem+env(safe-area-inset-bottom))]"
          )}
        >
          <span className="relative grid size-10 place-items-center rounded-full bg-primary-foreground/15">
            <ShoppingCartIcon className="size-5" />
            <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-white px-1 text-[0.7rem] font-bold text-primary">
              {unidades}
            </span>
          </span>
          <span className="flex-1 text-left font-heading font-semibold">
            Ver carrito
          </span>
          <span className="font-heading font-bold tabular-nums">
            {formatoGs(total)}
          </span>
        </button>
      )}

      <Sheet open={abierta} onOpenChange={setAbierta}>
        <SheetContent
          side="right"
          className="flex flex-col gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        >
          <SheetHeader className="border-b">
            <SheetTitle className="flex items-center gap-2 font-heading text-lg">
              <ShoppingCartIcon className="size-5 text-primary" />
              Carrito de compra
            </SheetTitle>
            <SheetDescription>
              Revisalo y envialo por WhatsApp. Te respondemos para confirmar
              disponibilidad y entrega.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-4">
            {items.length === 0 ? (
              <p className="py-16 text-center text-sm text-muted-foreground">
                Tu carrito está vacío.
              </p>
            ) : (
              <ul className="divide-y">
                {items.map((i) => {
                  const src = urlFoto(i.producto.foto_path)
                  return (
                    <li key={i.clave} className="flex gap-3 py-3">
                      <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                        {src ? (
                          <img
                            src={src}
                            alt=""
                            className="size-full object-cover"
                          />
                        ) : (
                          <img
                            src="/logo-labios.png"
                            alt=""
                            className="size-full object-contain p-2 opacity-25 grayscale"
                          />
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <p className="line-clamp-2 text-sm leading-snug font-medium">
                          {i.producto.nombre}
                        </p>
                        {i.tono && (
                          <p className="text-xs text-muted-foreground">
                            Tono: {i.tono}
                          </p>
                        )}
                        <div className="mt-auto flex items-center justify-between gap-2">
                          <div
                            className="flex items-center rounded-full border"
                            role="group"
                            aria-label={`Cantidad de ${i.producto.nombre}`}
                          >
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="rounded-full"
                              aria-label="Restar uno"
                              onClick={() =>
                                pedido.cantidad(i.clave, i.cantidad - 1)
                              }
                            >
                              {i.cantidad === 1 ? (
                                <Trash2Icon />
                              ) : (
                                <MinusIcon />
                              )}
                            </Button>
                            <span className="w-7 text-center text-sm font-semibold tabular-nums">
                              {i.cantidad}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="rounded-full"
                              aria-label="Sumar uno"
                              onClick={() =>
                                pedido.cantidad(i.clave, i.cantidad + 1)
                              }
                            >
                              <PlusIcon />
                            </Button>
                          </div>
                          <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
                            {formatoGs(i.subtotal)}
                          </span>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {items.length > 0 && (
            <SheetFooter className="gap-3 border-t bg-muted/40 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">
                  Total ({unidades} {unidades === 1 ? "producto" : "productos"})
                </span>
                <span className="font-heading text-2xl font-bold text-primary tabular-nums">
                  {formatoGs(total)}
                </span>
              </div>
              <p className="-mt-2 text-xs text-muted-foreground">
                Precios minoristas. Por mayor, consultanos.
              </p>
              <Input
                aria-label="Tu nombre"
                placeholder="Tu nombre (opcional)"
                autoComplete="given-name"
                maxLength={60}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="bg-background"
              />
              {enlace && (
                <Button asChild size="lg" className="h-12 text-base">
                  <a href={enlace} target="_blank" rel="noreferrer">
                    <SendIcon data-icon="inline-start" />
                    Enviar pedido por WhatsApp
                  </a>
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={() => {
                  pedido.vaciar()
                  setAbierta(false)
                }}
              >
                Vaciar carrito
              </Button>
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}
