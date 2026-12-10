import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Contenedor con el fondo de tarjeta de Krono. */
export function Panel({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={cn('rounded-2xl border border-borde bg-panel p-4 sm:p-5', className)} {...props} />
}

export function EncabezadoPanel({ titulo, accion, descripcion }: { titulo: ReactNode; accion?: ReactNode; descripcion?: ReactNode }) {
  return (
    <header className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-display text-base font-semibold text-texto">{titulo}</h2>
        {descripcion && <p className="mt-0.5 text-sm text-texto-2">{descripcion}</p>}
      </div>
      {accion}
    </header>
  )
}
