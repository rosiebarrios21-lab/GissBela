import { cn } from "@/lib/utils"

type Props = {
  /** "vertical" para el login, "horizontal" para la barra lateral. */
  variante?: "vertical" | "horizontal"
  className?: string
}

/**
 * Logo de GissBela: los labios (imagen) + el nombre en texto,
 * para que se lea bien en tema claro, oscuro y sobre la barra bordo.
 */
export function MarcaGissBela({ variante = "vertical", className }: Props) {
  if (variante === "horizontal") {
    return (
      <div className={cn("flex min-w-0 items-center gap-2", className)}>
        <img
          src="/logo-labios.png"
          alt=""
          className="size-11 shrink-0 object-contain drop-shadow-sm"
        />
        <div className="grid min-w-0 leading-none">
          <span className="flex items-baseline gap-1 truncate text-xl">
            <span className="font-giss">Giss</span>
            <span className="font-bela">Bela</span>
          </span>
          <span className="truncate font-heading text-[0.6rem] font-semibold tracking-[0.3em] uppercase opacity-80">
            Bar Beauty
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className={cn("flex flex-col items-center text-center", className)}>
      <img
        src="/logo-labios.png"
        alt=""
        className="w-36 object-contain drop-shadow-md"
      />
      <h1 className="mt-1 flex items-baseline gap-2 text-5xl leading-none">
        <span className="font-giss text-primary">Giss</span>
        <span className="font-bela">Bela</span>
      </h1>
      <span className="mt-2 font-heading text-sm font-semibold tracking-[0.4em] uppercase">
        Bar Beauty
      </span>
    </div>
  )
}
