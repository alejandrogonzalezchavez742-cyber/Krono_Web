import { useState } from 'react'
import { Archive, Check, ChevronDown, Eye, EyeOff, History, MoveRight, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Panel } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { AccionTarea, HistorialTarea } from '@/types/database'
import { useAuth } from '@/features/auth/AuthProvider'

const VERBO: Record<AccionTarea, string> = {
  creada: 'creó',
  editada: 'editó',
  movida: 'movió',
  completada: 'completó',
  reabierta: 'reabrió',
  ocultada: 'ocultó',
  mostrada: 'volvió a mostrar',
  eliminada: 'eliminó',
}

/** Los mismos verbos cuando lo hice yo: "Tú editaste", no "Tú editó". */
const VERBO_TU: Record<AccionTarea, string> = {
  creada: 'creaste',
  editada: 'editaste',
  movida: 'moviste',
  completada: 'completaste',
  reabierta: 'reabriste',
  ocultada: 'ocultaste',
  mostrada: 'volviste a mostrar',
  eliminada: 'eliminaste',
}

const ICONO: Record<AccionTarea, typeof Plus> = {
  creada: Plus,
  editada: Pencil,
  movida: MoveRight,
  completada: Check,
  reabierta: RotateCcw,
  ocultada: EyeOff,
  mostrada: Eye,
  eliminada: Trash2,
}

const relativo = new Intl.RelativeTimeFormat('es-MX', { numeric: 'auto' })

export function hace(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (min < 1) return 'justo ahora'
  if (min < 60) return relativo.format(-min, 'minute')
  if (min < 1440) return relativo.format(-Math.round(min / 60), 'hour')
  return relativo.format(-Math.round(min / 1440), 'day')
}

/** "Tú" si lo hice yo; si no, el nombre de quien lo hizo. */
export function useNombreAutor() {
  const { userId } = useAuth()
  return (h: Pick<HistorialTarea, 'autor_id' | 'autor_nombre'>) => (h.autor_id && h.autor_id === userId ? 'Tú' : h.autor_nombre)
}

/** Última modificación de cada tarjeta, a partir del historial del tablero. */
export function ultimoCambioPorTarea(historial: HistorialTarea[] | undefined): Map<string, HistorialTarea> {
  const mapa = new Map<string, HistorialTarea>()
  // El historial llega del más reciente al más antiguo
  for (const h of historial ?? []) if (!mapa.has(h.evento_id)) mapa.set(h.evento_id, h)
  return mapa
}

/** Panel plegable con quién cambió qué y cuándo. */
export function Actividad({ historial }: { historial: HistorialTarea[] | undefined }) {
  const [abierto, setAbierto] = useState(false)
  const autor = useNombreAutor()
  const lista = historial ?? []
  const visibles = abierto ? lista : lista.slice(0, 5)

  return (
    <Panel>
      <header className="mb-3 flex items-center gap-2">
        <History className="size-4 text-texto-2" aria-hidden />
        <h3 className="font-display text-base font-semibold">Actividad</h3>
        <span className="text-sm text-texto-2">quién cambió qué</span>
      </header>
      {lista.length ? (
        <>
          <ol className="flex flex-col">
            {visibles.map((h) => {
              const Icono = ICONO[h.accion]
              return (
                <li key={h.id} className="flex items-start gap-3 border-l border-borde py-1.5 pl-3">
                  <Icono className={cn('mt-0.5 size-3.5 shrink-0', h.accion === 'eliminada' ? 'text-tarea-texto' : 'text-texto-2')} aria-hidden />
                  <p className="min-w-0 flex-1 text-sm">
                    <strong className="font-semibold">{autor(h)}</strong> {(autor(h) === 'Tú' ? VERBO_TU : VERBO)[h.accion]} <span className="font-medium">«{h.titulo}»</span>
                    {h.detalle && (
                      <span className="text-texto-2">
                        {h.accion === 'editada' ? ': ' : ' · '}
                        {h.detalle}
                      </span>
                    )}
                  </p>
                  <time dateTime={h.creado_en} className="shrink-0 text-xs text-texto-3" title={new Date(h.creado_en).toLocaleString('es-MX')}>
                    {hace(h.creado_en)}
                  </time>
                </li>
              )
            })}
          </ol>
          {lista.length > 5 && (
            <button
              type="button"
              onClick={() => setAbierto(!abierto)}
              className="mt-2 inline-flex items-center gap-1 text-sm text-acento-texto hover:underline"
              aria-expanded={abierto}
            >
              <ChevronDown className={cn('size-4 transition-transform', abierto && 'rotate-180')} aria-hidden />
              {abierto ? 'Ver menos' : `Ver todo (${lista.length})`}
            </button>
          )}
        </>
      ) : (
        <p className="flex items-center gap-2 text-sm text-texto-2">
          <Archive className="size-4" aria-hidden />
          Aún no hay cambios registrados en este tablero.
        </p>
      )}
    </Panel>
  )
}
