import type { FechaISO, HoraISO } from '@/types/database'
import { deISO } from './fechas'

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
const diaMes = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })
const diaMesLargo = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' })
const fechaLarga = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
const mesAnio = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' })

export const formatoMoneda = (n: number) => moneda.format(n)
export const formatoDiaMes = (f: FechaISO) => diaMes.format(deISO(f))
/** '2026-12-08' → '8 de diciembre' */
export const formatoDiaMesLargo = (f: FechaISO) => diaMesLargo.format(deISO(f))
export const formatoFechaLarga = (f: FechaISO) => mayuscula(fechaLarga.format(deISO(f)))
export const formatoMesAnio = (anio: number, mes: number) => mayuscula(mesAnio.format(new Date(anio, mes, 1)))

/** '14:30:00' → '14:30' */
export const formatoHora = (h: HoraISO | null) => (h ? h.slice(0, 5) : '')

/** 4500 s → '1 h 15 min'; 300 s → '5 min' */
export function formatoDuracion(segundos: number): string {
  const min = Math.round(segundos / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const resto = min % 60
  return resto ? `${h} h ${resto} min` : `${h} h`
}

/** 1500 → '25:00' */
export function formatoReloj(segundos: number): string {
  const s = Math.max(0, Math.ceil(segundos))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function mayuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** Para buscar sin importar acentos ni mayúsculas, como el directorio de Krono. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}
