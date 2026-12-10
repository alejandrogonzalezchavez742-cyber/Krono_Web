import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type AlineacionGlobo = 'inicio' | 'centro' | 'fin'

const posicion: Record<AlineacionGlobo, string> = {
  inicio: 'left-0',
  centro: 'left-1/2 -translate-x-1/2',
  fin: 'right-0',
}

/**
 * Globo de información al pasar el ratón (o al enfocar con teclado el
 * elemento que lo contiene). Es visual: el texto equivalente debe ir en el
 * aria-label del control, porque el globo se oculta a lectores de pantalla.
 * Usa los colores invertidos del tema, así contrasta en claro y en oscuro.
 */
export function Globo({ contenido, alinear = 'centro', children }: { contenido: ReactNode; alinear?: AlineacionGlobo; children: ReactNode }) {
  return (
    <span className="group/globo relative inline-flex">
      {children}
      <span
        aria-hidden
        className={cn(
          'pointer-events-none invisible absolute bottom-full z-30 mb-2 w-max max-w-60 rounded-lg bg-texto px-2.5 py-1.5 text-left text-xs leading-snug font-normal text-fondo opacity-0 shadow-tarjeta',
          'transition-opacity duration-150 group-hover/globo:visible group-hover/globo:opacity-100 group-hover/globo:delay-100',
          posicion[alinear],
        )}
      >
        {contenido}
      </span>
    </span>
  )
}
