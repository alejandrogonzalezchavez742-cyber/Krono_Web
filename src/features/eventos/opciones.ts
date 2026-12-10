import type { Contexto, EstadoEvento, Prioridad } from '@/types/database'

export const ESTADOS: { valor: EstadoEvento; etiqueta: string; vacio: string }[] = [
  { valor: 'por_hacer', etiqueta: 'Por hacer', vacio: 'Nada pendiente. Buen momento para planificar.' },
  { valor: 'en_progreso', etiqueta: 'En progreso', vacio: 'Todavía no hay nada en marcha.' },
  { valor: 'completada', etiqueta: 'Completada', vacio: 'Tus logros aparecerán aquí.' },
]

export const PRIORIDADES: { valor: Prioridad; etiqueta: string }[] = [
  { valor: 'alta', etiqueta: 'Alta · prioritaria' },
  { valor: 'media', etiqueta: 'Media' },
  { valor: 'baja', etiqueta: 'Baja' },
]

export const CONTEXTOS: { valor: Contexto; etiqueta: string }[] = [
  { valor: 'trabajo', etiqueta: 'Trabajo' },
  { valor: 'casa', etiqueta: 'Casa' },
  { valor: 'amigos', etiqueta: 'Amigos' },
]

export const ORDEN_PRIORIDAD: Record<Prioridad, number> = { alta: 0, media: 1, baja: 2 }
