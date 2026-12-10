/**
 * Fechas de calendario como texto 'YYYY-MM-DD' en hora LOCAL.
 * Evita los desfases de un día que provoca `new Date('2026-01-31')` (UTC).
 */
import type { FechaISO } from '@/types/database'

const pad = (n: number) => String(n).padStart(2, '0')

export function aISO(d: Date): FechaISO {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function deISO(iso: FechaISO): Date {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a!, m! - 1, d!)
}

export function hoyISO(): FechaISO {
  return aISO(new Date())
}

export function sumarDias(iso: FechaISO, dias: number): FechaISO {
  const d = deISO(iso)
  d.setDate(d.getDate() + dias)
  return aISO(d)
}

export function diasEntre(desde: FechaISO, hasta: FechaISO): number {
  return Math.round((deISO(hasta).getTime() - deISO(desde).getTime()) / 86_400_000)
}

/** Año y mes (0-11) de una fecha. */
export function anioMes(iso: FechaISO): { anio: number; mes: number } {
  const [a, m] = iso.split('-').map(Number)
  return { anio: a!, mes: m! - 1 }
}

export function ultimoDiaDelMes(anio: number, mes: number): number {
  return new Date(anio, mes + 1, 0).getDate()
}

/** Normaliza (anio, mes) cuando mes sale de 0-11: (2026, 12) → (2027, 0). */
export function normalizarMes(anio: number, mes: number): { anio: number; mes: number } {
  const d = new Date(anio, mes, 1)
  return { anio: d.getFullYear(), mes: d.getMonth() }
}

/** El día pedido, o el último del mes si no existe (31 en abril → 30). */
export function ajustarDia(anio: number, mes: number, dia: number): FechaISO {
  const n = normalizarMes(anio, mes)
  const d = Math.min(dia, ultimoDiaDelMes(n.anio, n.mes))
  return `${n.anio}-${pad(n.mes + 1)}-${pad(d)}`
}

/** 0 = domingo … 6 = sábado, como dias_semana en la base de datos. */
export function diaSemana(iso: FechaISO): number {
  return deISO(iso).getDay()
}

/** 42 días (6 semanas, de lunes a domingo) que cubren el mes en la cuadrícula. */
export function diasDeCuadricula(anio: number, mes: number): FechaISO[] {
  const primero = new Date(anio, mes, 1)
  const desplazamiento = (primero.getDay() + 6) % 7 // lunes = 0
  const inicio = aISO(new Date(anio, mes, 1 - desplazamiento))
  return Array.from({ length: 42 }, (_, i) => sumarDias(inicio, i))
}

export const dentro = (f: FechaISO, desde: FechaISO, hasta: FechaISO) => f >= desde && f <= hasta
