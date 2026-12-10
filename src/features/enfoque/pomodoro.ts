/**
 * Máquina de estados del temporizador Pomodoro, sin efectos secundarios.
 *
 * El tiempo se mide contra un instante de fin (`finEn`) en vez de restar un
 * segundo por tick: así no se atrasa si la pestaña queda en segundo plano y
 * el navegador espacia los intervalos.
 */
import type { TipoSesion } from '@/types/database'

export interface Duraciones {
  enfoque: number
  descanso_corto: number
  descanso_largo: number
  /** Enfoques completados antes de un descanso largo */
  ciclo: number
}

export interface Vinculo {
  eventoId: string | null
  habitoId: string | null
}

export interface EstadoPomodoro {
  modo: TipoSesion
  /** Duración total del modo, en segundos */
  planeados: number
  /** Restante cuando está en pausa; al correr se recalcula desde finEn */
  restantes: number
  corriendo: boolean
  finEn: number | null
  /** Primer arranque de esta sesión (ms); null si no ha empezado */
  inicioEn: number | null
  enfoquesCompletados: number
  vinculo: Vinculo
}

export type AccionPomodoro =
  | { tipo: 'modo'; modo: TipoSesion; duraciones: Duraciones }
  | { tipo: 'iniciar'; ahora: number }
  | { tipo: 'pausar'; ahora: number }
  | { tipo: 'tick'; ahora: number }
  | { tipo: 'reiniciar' }
  | { tipo: 'vincular'; vinculo: Vinculo }
  | { tipo: 'siguiente'; duraciones: Duraciones; enfoqueCompletado: boolean }

export const segundosDe = (modo: TipoSesion, d: Duraciones) => d[modo] * 60

export function estadoInicial(d: Duraciones): EstadoPomodoro {
  return {
    modo: 'enfoque',
    planeados: segundosDe('enfoque', d),
    restantes: segundosDe('enfoque', d),
    corriendo: false,
    finEn: null,
    inicioEn: null,
    enfoquesCompletados: 0,
    vinculo: { eventoId: null, habitoId: null },
  }
}

/** Qué descanso toca después de un enfoque. */
export function descansoTras(enfoquesCompletados: number, d: Duraciones): TipoSesion {
  return enfoquesCompletados > 0 && enfoquesCompletados % d.ciclo === 0 ? 'descanso_largo' : 'descanso_corto'
}

export function restantesAhora(e: EstadoPomodoro, ahora: number): number {
  return e.corriendo && e.finEn != null ? Math.max(0, (e.finEn - ahora) / 1000) : e.restantes
}

/** Segundos efectivos (sin pausas) que lleva la sesión. */
export function transcurridos(e: EstadoPomodoro, ahora: number): number {
  return Math.round(e.planeados - restantesAhora(e, ahora))
}

function preparar(e: EstadoPomodoro, modo: TipoSesion, d: Duraciones): EstadoPomodoro {
  const s = segundosDe(modo, d)
  return { ...e, modo, planeados: s, restantes: s, corriendo: false, finEn: null, inicioEn: null }
}

export function reducirPomodoro(e: EstadoPomodoro, a: AccionPomodoro): EstadoPomodoro {
  switch (a.tipo) {
    case 'modo':
      return preparar(e, a.modo, a.duraciones)
    case 'iniciar':
      if (e.corriendo || e.restantes <= 0) return e
      return { ...e, corriendo: true, finEn: a.ahora + e.restantes * 1000, inicioEn: e.inicioEn ?? a.ahora }
    case 'pausar':
      if (!e.corriendo) return e
      return { ...e, corriendo: false, finEn: null, restantes: restantesAhora(e, a.ahora) }
    case 'tick': {
      if (!e.corriendo) return e
      const r = restantesAhora(e, a.ahora)
      return r <= 0 ? { ...e, corriendo: false, finEn: null, restantes: 0 } : e
    }
    case 'reiniciar':
      return { ...e, restantes: e.planeados, corriendo: false, finEn: null, inicioEn: null }
    case 'vincular':
      return { ...e, vinculo: a.vinculo }
    case 'siguiente': {
      // Tras un enfoque toca descanso; tras un descanso, otro enfoque
      if (e.modo !== 'enfoque') return preparar(e, 'enfoque', a.duraciones)
      const completados = e.enfoquesCompletados + (a.enfoqueCompletado ? 1 : 0)
      return preparar({ ...e, enfoquesCompletados: completados }, descansoTras(completados, a.duraciones), a.duraciones)
    }
  }
}
