import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Variante = 'primario' | 'secundario' | 'fantasma' | 'peligro'
type Tamano = 'sm' | 'md'

const variantes: Record<Variante, string> = {
  primario: 'bg-acento text-sobre-acento hover:bg-acento-hover',
  secundario: 'bg-superficie text-texto border border-borde hover:bg-hover',
  fantasma: 'text-texto-2 hover:bg-hover hover:text-texto',
  peligro: 'bg-tarea-tinte text-tarea-texto hover:bg-tarea hover:text-sobre-cat',
}

const tamanos: Record<Tamano, string> = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
}

export interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  tamano?: Tamano
  icono?: ReactNode
}

export function Boton({
  variante = 'primario',
  tamano = 'md',
  icono,
  className,
  children,
  type = 'button',
  ...props
}: BotonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-lg font-medium transition-colors',
        'disabled:pointer-events-none disabled:opacity-50',
        variantes[variante],
        tamanos[tamano],
        className,
      )}
      {...props}
    >
      {icono}
      {children}
    </button>
  )
}

export interface BotonIconoProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Obligatorio: es el nombre accesible del botón */
  etiqueta: string
}

export function BotonIcono({ etiqueta, className, children, type = 'button', ...props }: BotonIconoProps) {
  return (
    <button
      type={type}
      aria-label={etiqueta}
      title={etiqueta}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-texto-2 transition-colors',
        'hover:bg-hover hover:text-texto disabled:pointer-events-none disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
