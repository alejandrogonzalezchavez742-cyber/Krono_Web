import type { ReactNode } from 'react'
import { LoaderCircle, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/cn'

export function Cargando({ texto = 'Cargando…', className }: { texto?: string; className?: string }) {
  return (
    <div role="status" className={cn('flex items-center justify-center gap-2 py-8 text-sm text-texto-2', className)}>
      <LoaderCircle className="size-4 animate-spin" aria-hidden />
      {texto}
    </div>
  )
}

export function MensajeError({ error }: { error: unknown }) {
  const texto = error instanceof Error ? error.message : 'Algo salió mal.'
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg bg-tarea-tinte px-3 py-2 text-sm text-tarea-texto">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      {texto}
    </div>
  )
}

export function EstadoVacio({ icono, titulo, descripcion, accion }: { icono?: ReactNode; titulo: string; descripcion?: string; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      {icono && <div className="text-texto-3">{icono}</div>}
      <p className="text-sm font-medium text-texto">{titulo}</p>
      {descripcion && <p className="max-w-sm text-sm text-texto-2">{descripcion}</p>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  )
}
