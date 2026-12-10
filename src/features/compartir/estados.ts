import type { TonoInsignia } from '@/components/ui'
import type { EstadoCompartido } from '@/types/database'

export const NOMBRE_ESTADO: Record<EstadoCompartido, string> = {
  pendiente: 'Pendiente',
  aceptado: 'Aceptado',
  rechazado: 'Rechazado',
}

export const TONO_ESTADO: Record<EstadoCompartido, TonoInsignia> = {
  pendiente: 'corte',
  aceptado: 'pago',
  rechazado: 'neutro',
}
