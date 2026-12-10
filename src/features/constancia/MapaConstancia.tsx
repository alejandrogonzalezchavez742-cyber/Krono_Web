import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { diaSemana, hoyISO, sumarDias } from '@/lib/fechas'
import { formatoDiaMes, formatoDuracion } from '@/lib/formato'
import type { ConstanciaDiaria } from '@/types/database'
import { nivelDeCalor, puntosDelDia } from './racha'

const COLOR = ['bg-calor-0', 'bg-calor-1', 'bg-calor-2', 'bg-calor-3', 'bg-calor-4'] as const

/**
 * Mapa de calor de la constancia: una columna por semana, una celda por día.
 * Mezcla minutos de enfoque, tareas completadas y hábitos cumplidos.
 */
export function MapaConstancia({ datos, semanas = 26 }: { datos: ConstanciaDiaria[]; semanas?: number }) {
  const hoy = hoyISO()
  const porDia = useMemo(() => new Map(datos.map((d) => [d.fecha, d])), [datos])
  // Termina en el domingo de esta semana; empieza en lunes
  const fin = sumarDias(hoy, (7 - diaSemana(hoy)) % 7)
  const inicio = sumarDias(fin, -(semanas * 7 - 1))
  const columnas = Array.from({ length: semanas }, (_, s) => Array.from({ length: 7 }, (_, d) => sumarDias(inicio, s * 7 + d)))

  return (
    <div>
      <div className="flex gap-[3px] overflow-x-auto pb-1" role="img" aria-label={`Constancia de las últimas ${semanas} semanas`}>
        {columnas.map((dias, i) => (
          <div key={i} className="flex flex-col gap-[3px]">
            {dias.map((f) => {
              const d = porDia.get(f)
              const nivel = d ? nivelDeCalor(puntosDelDia(d)) : 0
              const futuro = f > hoy
              return (
                <span
                  key={f}
                  title={
                    futuro
                      ? undefined
                      : `${formatoDiaMes(f)}: ${d ? `${formatoDuracion(d.minutos_enfoque * 60)} de enfoque, ${d.tareas_completadas} tareas, ${d.habitos_cumplidos} hábitos` : 'sin actividad'}`
                  }
                  className={cn('size-3 rounded-[3px]', futuro ? 'bg-transparent' : COLOR[nivel], f === hoy && 'ring-1 ring-texto-2')}
                />
              )
            })}
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-xs text-texto-2">
        Menos
        {COLOR.map((c) => (
          <span key={c} className={cn('size-3 rounded-[3px]', c)} aria-hidden />
        ))}
        Más
      </div>
    </div>
  )
}
