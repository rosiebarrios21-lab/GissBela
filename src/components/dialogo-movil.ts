/**
 * Clases para dialogos con formularios largos: en celular ocupan toda la
 * pantalla y los botones quedan fijos abajo; desde "sm" vuelven a ser modales.
 */
export const dialogoPantallaCompleta =
  "top-0 left-0 h-dvh max-h-dvh max-w-full translate-x-0 translate-y-0 overflow-y-auto rounded-none pt-[max(1rem,env(safe-area-inset-top))] sm:top-1/2 sm:left-1/2 sm:h-auto sm:max-h-[90svh] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:pt-4"

export const pieDialogoFijo =
  "sticky -bottom-4 flex-row bg-popover pb-[max(1rem,env(safe-area-inset-bottom))] *:flex-1 sm:bg-muted/50 sm:pb-4 sm:*:flex-none"

/** En pantallas tactiles no enfocar el primer campo: abriria el teclado de golpe. */
export function evitarFocoEnTactil(e: Event) {
  if (window.matchMedia("(pointer: coarse)").matches) e.preventDefault()
}
