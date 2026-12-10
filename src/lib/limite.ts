import type { FechaISO, HoraISO } from '@/types/database'
import { deISO } from './fechas'
import { formatoDiaMes, formatoHora } from './formato'

export interface EstadoLimite {
  /** "12 dic, 18:00" */
  cuando: string
  /** "vence en 3 h", "venció hace 2 días" */
  texto: string
  vencida: boolean
  /** Faltan menos de 24 horas */
  urgente: boolean
}

/** Instante límite: la fecha a esa hora, o al final del día si no tiene hora. */
export function instanteLimite(fecha: FechaISO, hora: HoraISO | null): Date {
  const d = deISO(fecha)
  const [h, m] = (hora ?? '23:59').split(':').map(Number)
  d.setHours(h!, m!, 0, 0)
  return d
}

function lapso(ms: number): string {
  const min = Math.round(ms / 60_000)
  if (min < 60) return `${Math.max(1, min)} min`
  const h = Math.round(min / 60)
  if (h < 48) return `${h} h`
  const dias = Math.round(h / 24)
  return `${dias} días`
}

export function estadoLimite(fecha: FechaISO, hora: HoraISO | null, ahora: Date = new Date()): EstadoLimite {
  const ms = instanteLimite(fecha, hora).getTime() - ahora.getTime()
  const vencida = ms < 0
  return {
    cuando: formatoDiaMes(fecha) + (hora ? `, ${formatoHora(hora)}` : ''),
    texto: vencida ? `venció hace ${lapso(-ms)}` : `vence en ${lapso(ms)}`,
    vencida,
    urgente: !vencida && ms < 86_400_000,
  }
}
