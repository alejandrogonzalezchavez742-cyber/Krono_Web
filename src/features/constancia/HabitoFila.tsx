import { Check, Flame, Minus, Plus, Timer } from 'lucide-react'
import { BotonIcono } from '@/components/ui'
import { cn } from '@/lib/cn'
import { diaSemana, hoyISO } from '@/lib/fechas'
import { useRegistrarHabito } from './api'
import type { HabitoConAvance } from './useHabitosConAvance'

const INICIAL = ['D', 'L', 'M', 'M', 'J', 'V', 'S']

/** Un hábito con su avance de hoy, su racha y la última semana. */
export function HabitoFila({ item, onEditar }: { item: HabitoConAvance; onEditar?: () => void }) {
  const { habito: h, hoy, racha, semana, programadoHoy } = item
  const registrar = useRegistrarHabito()
  const cantidad = hoy?.cantidad ?? 0
  const cumplido = hoy?.cumplido ?? false
  // Máximo 100 por día (límite de la base de datos)
  const fijar = (n: number) => registrar.mutate({ habitoId: h.id, fecha: hoyISO(), cantidad: Math.min(100, Math.max(0, n)) })

  return (
    <li className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-hover">
      {h.meta_diaria === 1 ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={cumplido}
          aria-label={`${h.nombre}: marcar ${cumplido ? 'como no hecho' : 'como hecho'} hoy`}
          disabled={registrar.isPending}
          onClick={() => fijar(cantidad > 0 ? 0 : 1)}
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-lg border-2 transition-colors',
            cumplido ? 'border-pago bg-pago text-sobre-cat' : 'border-texto-3 hover:border-pago',
          )}
        >
          {cumplido && <Check className="size-4" strokeWidth={3} />}
        </button>
      ) : (
        <div className="flex shrink-0 items-center">
          <BotonIcono etiqueta={`Restar uno a ${h.nombre}`} className="size-7" disabled={cantidad === 0 || registrar.isPending} onClick={() => fijar(cantidad - 1)}>
            <Minus className="size-3.5" />
          </BotonIcono>
          <span className={cn('w-10 text-center text-sm tabular', cumplido && 'font-semibold text-pago-texto')}>
            {cantidad}/{h.meta_diaria}
          </span>
          <BotonIcono etiqueta={`Sumar uno a ${h.nombre}`} className="size-7" disabled={cantidad >= 100 || registrar.isPending} onClick={() => fijar(cantidad + 1)}>
            <Plus className="size-3.5" />
          </BotonIcono>
        </div>
      )}

      <button type="button" onClick={onEditar} disabled={!onEditar} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-medium">{h.nombre}</span>
        <span className="flex flex-wrap gap-x-2 text-xs text-texto-2">
          {!programadoHoy && <span>Hoy no toca</span>}
          {h.minutos_enfoque_meta != null && (
            <span className="inline-flex items-center gap-1 text-acento-texto">
              <Timer className="size-3" aria-hidden />
              {hoy?.minutos_enfoque ?? 0} de {h.minutos_enfoque_meta} min de enfoque
            </span>
          )}
        </span>
      </button>

      <div className="hidden gap-1 sm:flex" aria-label="Última semana">
        {semana.map((d) => (
          <span
            key={d.fecha}
            title={d.fecha}
            className={cn(
              'grid size-5 place-items-center rounded text-[10px]',
              d.cumplido ? 'bg-pago text-sobre-cat' : d.programado ? 'bg-hover text-texto-2' : 'text-texto-3',
            )}
          >
            {INICIAL[diaSemana(d.fecha)]}
          </span>
        ))}
      </div>

      <span
        className={cn('flex w-12 shrink-0 items-center justify-end gap-1 text-sm tabular', racha.actual ? 'text-corte-texto' : 'text-texto-3')}
        title={`Racha actual: ${racha.actual}. Mejor racha: ${racha.mejor}`}
      >
        <Flame className="size-4" aria-hidden />
        {racha.actual}
      </span>
    </li>
  )
}
