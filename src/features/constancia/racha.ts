/**
 * Rachas de constancia. Solo cuentan los días programados del hábito:
 * un hábito de lunes, miércoles y viernes no pierde la racha en martes.
 * Hoy todavía no cumplido no rompe la racha: el día aún no termina.
 */
import { diaSemana, sumarDias } from '@/lib/fechas'
import type { FechaISO } from '@/types/database'

export interface Racha {
  actual: number
  mejor: number
}

export function calcularRacha(
  diasSemana: number[],
  cumplidos: ReadonlySet<FechaISO>,
  hoy: FechaISO,
  desde: FechaISO,
): Racha {
  const programado = (f: FechaISO) => diasSemana.includes(diaSemana(f))

  let actual = 0
  let f = hoy
  if (programado(f) && !cumplidos.has(f)) f = sumarDias(f, -1)
  for (; f >= desde; f = sumarDias(f, -1)) {
    if (!programado(f)) continue
    if (!cumplidos.has(f)) break
    actual++
  }

  let mejor = 0
  let corrida = 0
  for (let d = desde; d <= hoy; d = sumarDias(d, 1)) {
    if (!programado(d)) continue
    if (cumplidos.has(d)) mejor = Math.max(mejor, ++corrida)
    else if (d !== hoy) corrida = 0
  }

  return { actual, mejor: Math.max(mejor, actual) }
}

/** Nivel 0-4 del mapa de calor a partir de la actividad del día. */
export function nivelDeCalor(puntos: number): 0 | 1 | 2 | 3 | 4 {
  if (puntos <= 0) return 0
  if (puntos < 2) return 1
  if (puntos < 4) return 2
  if (puntos < 7) return 3
  return 4
}

/**
 * Puntos de actividad de un día: cada Pomodoro (25 min) vale 1, cada tarea
 * completada 1 y cada hábito cumplido 1. Así el mapa refleja enfoque,
 * avance y constancia a la vez.
 */
export function puntosDelDia(d: { minutos_enfoque: number; tareas_completadas: number; habitos_cumplidos: number }): number {
  return d.minutos_enfoque / 25 + d.tareas_completadas + d.habitos_cumplidos
}
