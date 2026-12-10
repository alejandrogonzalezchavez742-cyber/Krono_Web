import { Check, Timer } from 'lucide-react'
import { useNavigate } from 'react-router'
import { BotonIcono, Insignia } from '@/components/ui'
import { cn } from '@/lib/cn'
import { formatoDuracion, formatoHora, formatoMoneda } from '@/lib/formato'
import type { EnfoquePorEvento } from '@/types/database'
import { MarcaCategoria } from '@/features/calendario/MarcaCategoria'
import type { Ocurrencia } from '@/features/calendario/ocurrencias'
import { useEnfoque } from '@/features/enfoque/EnfoqueProvider'
import { useCambiarEstado } from './api'

interface Props {
  o: Ocurrencia
  enfoque?: EnfoquePorEvento
  onAbrir: (o: Ocurrencia) => void
  /** Muestra la fecha (en listas de varios días) */
  conFecha?: string
}

/**
 * Una línea del calendario: evento, cumpleaños, corte o pago. Las tareas
 * se pueden completar y enfocar desde aquí.
 */
export function OcurrenciaFila({ o, enfoque, onAbrir, conFecha }: Props) {
  const cambiar = useCambiarEstado()
  const { enfocarEnEvento, enfocarEnCompartido } = useEnfoque()
  const navegar = useNavigate()
  const evento = o.origen.tipo === 'evento' ? o.origen.evento : null
  // Tarea suelta que me compartieron, o tarjeta con enfoque de un tablero compartido
  const recibido = o.origen.tipo === 'compartido' ? o.origen.recibido : null
  const tareaDeTablero =
    o.origen.tipo === 'compartido' && recibido?.tipo === 'tablero' && recibido.datos && !recibido.datos.terminado
      ? recibido.datos.tareas.find((t) => t.id === (o.origen as { tareaId?: string }).tareaId && t.con_enfoque)
      : undefined
  const tareaCompartida = recibido && (recibido.tipo === 'evento' || tareaDeTablero) ? recibido : null

  return (
    <li className="group flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-hover">
      {evento ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={o.completada}
          aria-label={`Marcar "${o.titulo}" como ${o.completada ? 'pendiente' : 'completada'}`}
          onClick={() => cambiar.mutate({ id: evento.id, estado: o.completada ? 'por_hacer' : 'completada' })}
          className={cn(
            'grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors',
            o.completada ? 'border-pago bg-pago text-sobre-cat' : 'border-texto-3 hover:border-pago',
          )}
        >
          {o.completada && <Check className="size-3" strokeWidth={3} />}
        </button>
      ) : (
        <span className="size-5 shrink-0" aria-hidden />
      )}
      <button type="button" onClick={() => onAbrir(o)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <MarcaCategoria categoria={o.categoria} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className={cn('truncate text-sm font-medium', o.completada && 'text-texto-3 line-through')}>{o.titulo}</span>
            {o.prioritaria && !o.completada && <Insignia tono="tarea">★ Prioritaria</Insignia>}
            {o.etiqueta && <Insignia tono="junta">{o.etiqueta}</Insignia>}
            {o.de && <Insignia tono="acento">De {o.de}</Insignia>}
          </span>
          <span className="flex flex-wrap gap-x-2 text-xs text-texto-2">
            {conFecha && <span>{conFecha}</span>}
            {o.hora && <span className="tabular">{formatoHora(o.hora)}</span>}
            {o.monto != null && <span className="tabular font-medium text-texto">{formatoMoneda(o.monto)}</span>}
            {o.detalle && <span className="truncate">{o.detalle}</span>}
            {evento?.con_enfoque && enfoque && enfoque.segundos > 0 && (
              <span className="text-acento-texto">{formatoDuracion(enfoque.segundos)} de enfoque</span>
            )}
          </span>
        </span>
      </button>
      {tareaCompartida && !o.completada && (
        <BotonIcono
          etiqueta={`Enfocarme en "${o.titulo}" (de ${o.de})`}
          className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={() => {
            enfocarEnCompartido(tareaCompartida.id, tareaDeTablero?.id)
            void navegar('/enfoque')
          }}
        >
          <Timer className="size-4" />
        </BotonIcono>
      )}
      {evento && !o.completada && evento.con_enfoque && (
        <BotonIcono
          etiqueta={`Enfocarme en "${o.titulo}"`}
          className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={() => {
            enfocarEnEvento(evento.id)
            void navegar('/enfoque')
          }}
        >
          <Timer className="size-4" />
        </BotonIcono>
      )}
    </li>
  )
}
