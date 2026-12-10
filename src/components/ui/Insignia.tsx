import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type TonoInsignia = 'neutro' | 'tarea' | 'junta' | 'cumple' | 'corte' | 'pago' | 'acento'

const tonos: Record<TonoInsignia, string> = {
  neutro: 'bg-hover text-texto-2',
  tarea: 'bg-tarea-tinte text-tarea-texto',
  junta: 'bg-junta-tinte text-junta-texto',
  cumple: 'bg-cumple-tinte text-cumple-texto',
  corte: 'bg-corte-tinte text-corte-texto',
  pago: 'bg-pago-tinte text-pago-texto',
  acento: 'bg-seleccion text-acento-texto',
}

export function Insignia({ tono = 'neutro', children, className }: { tono?: TonoInsignia; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium', tonos[tono], className)}>
      {children}
    </span>
  )
}
