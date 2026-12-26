import type * as React from "react"

// Iconos propios (lucide no trae labios ni cabello), con el mismo estilo:
// 24x24, trazo de 2 y currentColor, para que se vean como los demas.

type Props = React.SVGProps<SVGSVGElement>

function Base({ children, ...props }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  )
}

/** Labios. */
export function LabiosIcon(props: Props) {
  return (
    <Base {...props}>
      <path d="M2 12c2.5-3 5-5.5 7.5-5.5 1.3 0 2 1 2.5 1.5.5-.5 1.2-1.5 2.5-1.5 2.5 0 5 2.5 7.5 5.5-3 3.5-6 6-10 6s-7-2.5-10-6z" />
      <path d="M2 12c4 .8 7 1 10 1s6-.2 10-1" />
    </Base>
  )
}

/** Silueta de mujer con cabello largo. */
export function CabelloIcon(props: Props) {
  return (
    <Base {...props}>
      <path d="M12 2.5c-4 0-6.5 3-6.5 7 0 2.5-.5 4.5-2 6.5 1.5 1 3.5 1.2 5 .5" />
      <path d="M12 2.5c4 0 6.5 3 6.5 7 0 2.5.5 4.5 2 6.5-1.5 1-3.5 1.2-5 .5" />
      <path d="M8.5 9.5c2 0 4.5-1.5 5.5-3.5 1 1.5 1.5 2.5 1.5 4 0 2.5-1.5 4.5-3.5 4.5s-3.5-2-3.5-4.5z" />
      <path d="M5.5 21.5c.5-2.5 3-4 6.5-4s6 1.5 6.5 4" />
    </Base>
  )
}
