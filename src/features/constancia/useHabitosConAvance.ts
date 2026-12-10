import { useMemo } from 'react'
import { aISO, diaSemana, hoyISO, sumarDias } from '@/lib/fechas'
import type { AvanceHabito, Habito } from '@/types/database'
import { DIAS_HISTORIAL, useAvanceHabitos, useHabitos } from './api'
import { calcularRacha, type Racha } from './racha'

export interface HabitoConAvance {
  habito: Habito
  hoy: AvanceHabito | null
  programadoHoy: boolean
  racha: Racha
  /** Últimos 7 días, del más antiguo a hoy */
  semana: { fecha: string; cumplido: boolean; programado: boolean }[]
}

export function useHabitosConAvance() {
  const desde = sumarDias(hoyISO(), -DIAS_HISTORIAL)
  const habitos = useHabitos()
  const avance = useAvanceHabitos(desde)

  const lista = useMemo<HabitoConAvance[]>(() => {
    const hoy = hoyISO()
    const dia = new Date().getDay()
    return (habitos.data ?? []).map((h) => {
      const propios = (avance.data ?? []).filter((a) => a.habito_id === h.id)
      const cumplidos = new Set(propios.filter((a) => a.cumplido).map((a) => a.fecha))
      // En hora local: un hábito creado a las 19:00 en México es de ese día, no del siguiente en UTC
      const creado = aISO(new Date(h.creado_en))
      return {
        habito: h,
        hoy: propios.find((a) => a.fecha === hoy) ?? null,
        programadoHoy: h.dias_semana.includes(dia),
        racha: calcularRacha(h.dias_semana, cumplidos, hoy, creado < desde ? desde : creado),
        semana: Array.from({ length: 7 }, (_, i) => {
          const f = sumarDias(hoy, i - 6)
          return { fecha: f, cumplido: cumplidos.has(f), programado: h.dias_semana.includes(diaSemana(f)) }
        }),
      }
    })
  }, [habitos.data, avance.data])

  return { lista, cargando: habitos.isPending || avance.isPending, error: habitos.error ?? avance.error }
}
