import { Banknote, Cake, CreditCard, Pin, Star, Users, type LucideIcon } from 'lucide-react'
import type { TonoInsignia } from '@/components/ui'

/** Las categorías visuales de Krono, en su orden de desempate. */
export type Categoria = 'prioritaria' | 'tarea' | 'junta' | 'cumpleanos' | 'corte' | 'pago'

interface DefinicionCategoria {
  nombre: string
  icono: LucideIcon
  /** Clase de fondo sólido para el punto */
  punto: string
  /** Clase de texto para el ícono */
  texto: string
  tono: TonoInsignia
}

export const CATEGORIAS: Record<Categoria, DefinicionCategoria> = {
  prioritaria: { nombre: 'Prioritarias', icono: Star, punto: 'bg-tarea', texto: 'text-tarea', tono: 'tarea' },
  tarea: { nombre: 'Asuntos importantes', icono: Pin, punto: 'bg-tarea', texto: 'text-tarea', tono: 'tarea' },
  junta: { nombre: 'Juntas', icono: Users, punto: 'bg-junta', texto: 'text-junta', tono: 'junta' },
  cumpleanos: { nombre: 'Cumpleaños', icono: Cake, punto: 'bg-cumple', texto: 'text-cumple', tono: 'cumple' },
  corte: { nombre: 'Cortes de tarjeta', icono: CreditCard, punto: 'bg-corte', texto: 'text-corte', tono: 'corte' },
  pago: { nombre: 'Límite de pago', icono: Banknote, punto: 'bg-pago', texto: 'text-pago', tono: 'pago' },
}

export const ORDEN_CATEGORIAS = Object.keys(CATEGORIAS) as Categoria[]
