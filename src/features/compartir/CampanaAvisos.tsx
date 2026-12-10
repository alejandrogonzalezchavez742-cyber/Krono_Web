import { useEffect, useRef, useState } from 'react'
import { AlarmClock, Banknote, Bell, Check, CreditCard, Hourglass, Sunrise, MessageSquare, MoveRight, Share2, Timer, X } from 'lucide-react'
import { useNavigate } from 'react-router'
import { cn } from '@/lib/cn'
import { notificar } from '@/lib/notificaciones'
import type { Aviso, TipoAviso } from '@/types/database'
import { useAvisos, useMarcarAvisosLeidos } from './api'

const ICONO: Record<TipoAviso, typeof Bell> = {
  compartido_nuevo: Share2,
  compartido_aceptado: Check,
  compartido_rechazado: X,
  compartido_quitado: X,
  nota_nueva: MessageSquare,
  enfoque_terminado: Timer,
  tarea_movida: MoveRight,
  corte_proximo: CreditCard,
  pago_proximo: Banknote,
  tarea_vence: AlarmClock,
  tarea_por_vencer: Hourglass,
  resumen_dia: Sunrise,
}

/** A dónde lleva cada aviso al pulsarlo. */
function destinoDe(a: Aviso): string {
  if (a.tipo === 'tarea_movida') return '/tablero'
  if (a.tipo === 'tarea_vence' || a.tipo === 'tarea_por_vencer') return a.texto.startsWith('Faltan') || a.texto.startsWith('Llegó') ? '/tablero' : '/calendario'
  if (a.tipo === 'resumen_dia') return '/'
  // Recordatorio de una tarjeta mía: a Tarjetas; de una compartida: al calendario
  if (a.tipo === 'corte_proximo' || a.tipo === 'pago_proximo') return a.compartido_id ? '/calendario' : '/tarjetas'
  return '/compartido'
}

const cuando = new Intl.RelativeTimeFormat('es-MX', { numeric: 'auto' })
function hace(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (min < 60) return cuando.format(-min, 'minute')
  if (min < 1440) return cuando.format(-Math.round(min / 60), 'hour')
  return cuando.format(-Math.round(min / 1440), 'day')
}

/**
 * Avisos de lo compartido: solicitudes, respuestas, notas y enfoques
 * terminados. Los nuevos también llegan como notificación del sistema.
 */
export function CampanaAvisos() {
  const { data: avisos } = useAvisos()
  const marcar = useMarcarAvisosLeidos()
  const navegar = useNavigate()
  const [abierto, setAbierto] = useState(false)
  const contenedor = useRef<HTMLDivElement>(null)
  const vistos = useRef<Set<string> | null>(null)

  const sinLeer = (avisos ?? []).filter((a) => !a.leido)

  // Notificación del sistema solo para los que llegan con la app abierta
  useEffect(() => {
    if (!avisos) return
    if (vistos.current) {
      for (const a of avisos) if (!a.leido && !vistos.current.has(a.id)) notificar('Krono', a.texto, `aviso-${a.id}`)
    }
    vistos.current = new Set(avisos.map((a) => a.id))
  }, [avisos])

  // Cerrar al hacer clic fuera o con Escape
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => contenedor.current && !contenedor.current.contains(e.target as Node) && setAbierto(false)
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false)
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', fuera)
      document.removeEventListener('keydown', escape)
    }
  }, [abierto])

  function alternar() {
    const abrir = !abierto
    setAbierto(abrir)
    // Al abrir, lo visto queda como leído
    if (abrir && sinLeer.length) marcar.mutate(sinLeer.map((a) => a.id))
  }

  return (
    <div ref={contenedor} className="relative">
      <button
        type="button"
        onClick={alternar}
        aria-expanded={abierto}
        aria-label={sinLeer.length ? `Avisos: ${sinLeer.length} sin leer` : 'Avisos'}
        title="Avisos"
        className="relative inline-flex size-9 items-center justify-center rounded-lg text-texto-2 hover:bg-hover hover:text-texto"
      >
        <Bell className="size-[18px]" />
        {sinLeer.length > 0 && (
          <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-tarea px-1 text-[10px] leading-4 font-semibold text-sobre-cat tabular">
            {sinLeer.length > 9 ? '9+' : sinLeer.length}
          </span>
        )}
      </button>

      {abierto && (
        <div className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-borde bg-fondo shadow-tarjeta">
          <header className="flex items-center justify-between border-b border-borde px-4 py-2.5">
            <h2 className="text-sm font-semibold">Avisos</h2>
            <button
              type="button"
              className="text-xs text-acento-texto hover:underline"
              onClick={() => {
                setAbierto(false)
                void navegar('/compartido')
              }}
            >
              Ver compartido
            </button>
          </header>
          {avisos?.length ? (
            <ul className="max-h-96 overflow-y-auto py-1">
              {avisos.map((a) => {
                const Icono = ICONO[a.tipo]
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setAbierto(false)
                        void navegar(destinoDe(a))
                      }}
                      className={cn('flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-hover', !a.leido && 'bg-seleccion/60')}
                    >
                      <Icono className="mt-0.5 size-4 shrink-0 text-acento-texto" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm">{a.texto}</span>
                        <span className="text-xs text-texto-3">{hace(a.creado_en)}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-sm text-texto-2">Sin avisos por ahora.</p>
          )}
        </div>
      )}
    </div>
  )
}
