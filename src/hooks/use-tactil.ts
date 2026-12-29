import * as React from "react"

const QUERY = "(pointer: coarse)"

function suscribir(onChange: () => void) {
  const mql = window.matchMedia(QUERY)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

/** true si el puntero principal es el dedo (celulares y tablets). */
export function useEsTactil() {
  return React.useSyncExternalStore(
    suscribir,
    () => window.matchMedia(QUERY).matches,
    () => false
  )
}
