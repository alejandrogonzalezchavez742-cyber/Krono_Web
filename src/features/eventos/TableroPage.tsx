import { useMemo, useState, type DragEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Search, Timer } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Boton, BotonIcono, Cargando, EstadoVacio, Insignia, MensajeError, Segmentado } from '@/components/ui'
import { cn } from '@/lib/cn'
import { hoyISO } from '@/lib/fechas'
import { formatoDiaMes, formatoDuracion, normalizar } from '@/lib/formato'
import type { EnfoquePorEvento, EstadoEvento, Evento, Prioridad } from '@/types/database'
import { useEditorOcurrencias } from '@/features/calendario/useEditorOcurrencias'
import { ETIQUETA_CONTEXTO } from '@/features/calendario/ocurrencias'
import { useEnfoque } from '@/features/enfoque/EnfoqueProvider'
import { useCambiarEstado, useEnfoquePorEvento, useEventosTablero, DIAS_COMPLETADAS_VISIBLES } from './api'
import { ESTADOS, ORDEN_PRIORIDAD } from './opciones'

type FiltroPrioridad = Prioridad | 'todas'

/**
 * Tablero Kanban de las tareas de Krono. Mover una tarjeta cambia su estado;
 * completarla aquí la marca también en el calendario.
 */
export function TableroPage() {
  const { data: eventos, isPending, error } = useEventosTablero()
  const { data: enfoque } = useEnfoquePorEvento()
  const cambiar = useCambiarEstado()
  const editor = useEditorOcurrencias()
  const [busqueda, setBusqueda] = useState('')
  const [prioridad, setPrioridad] = useState<FiltroPrioridad>('todas')
  const [arrastrando, setArrastrando] = useState<string | null>(null)
  const [destino, setDestino] = useState<EstadoEvento | null>(null)

  const columnas = useMemo(() => {
    const q = normalizar(busqueda.trim())
    const visibles = (eventos ?? []).filter(
      (e) =>
        (prioridad === 'todas' || e.prioridad === prioridad) &&
        (!q || normalizar(`${e.titulo} ${e.notas ?? ''}`).includes(q)),
    )
    // Prioridad primero, luego lo que vence antes; las sin fecha al final
    visibles.sort(
      (a, b) =>
        ORDEN_PRIORIDAD[a.prioridad] - ORDEN_PRIORIDAD[b.prioridad] ||
        (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999') ||
        a.titulo.localeCompare(b.titulo, 'es'),
    )
    return ESTADOS.map((s) => ({ ...s, eventos: visibles.filter((e) => e.estado === s.valor) }))
  }, [eventos, busqueda, prioridad])

  function soltar(e: DragEvent, estado: EstadoEvento) {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain')
    setDestino(null)
    setArrastrando(null)
    const ev = eventos?.find((x) => x.id === id)
    if (ev && ev.estado !== estado) cambiar.mutate({ id, estado })
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-display text-xl font-semibold">Tablero</h1>
        <label className="relative">
          <span className="sr-only">Buscar tareas</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-3" aria-hidden />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar…"
            className="h-9 w-52 rounded-lg border border-borde bg-superficie pr-3 pl-9 text-sm focus:border-acento focus:outline-none"
          />
        </label>
        <Segmentado
          etiqueta="Filtrar por prioridad"
          valor={prioridad}
          onCambio={setPrioridad}
          opciones={[
            { valor: 'todas', etiqueta: 'Todas' },
            { valor: 'alta', etiqueta: 'Alta' },
            { valor: 'media', etiqueta: 'Media' },
            { valor: 'baja', etiqueta: 'Baja' },
          ]}
        />
        <Boton icono={<Plus className="size-4" />} onClick={() => editor.nuevoEvento(null)}>
          Nueva tarea
        </Boton>
      </header>

      {error && <MensajeError error={error} />}
      {cambiar.error && <MensajeError error={cambiar.error} />}

      {isPending ? (
        <Cargando />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {columnas.map((col, i) => (
            <section
              key={col.valor}
              aria-labelledby={`col-${col.valor}`}
              onDragOver={(e) => {
                e.preventDefault()
                setDestino(col.valor)
              }}
              onDragLeave={() => setDestino(null)}
              onDrop={(e) => soltar(e, col.valor)}
              className={cn(
                'flex min-h-48 flex-col rounded-2xl border bg-panel p-3 transition-colors',
                destino === col.valor ? 'border-acento bg-seleccion' : 'border-borde',
              )}
            >
              <header className="mb-2 flex items-center justify-between px-1">
                <h2 id={`col-${col.valor}`} className="text-sm font-semibold">
                  {col.etiqueta} <span className="ml-1 font-normal text-texto-2">{col.eventos.length}</span>
                </h2>
                {col.valor !== 'completada' && (
                  <BotonIcono etiqueta={`Agregar en ${col.etiqueta}`} onClick={() => editor.nuevoEvento(null, col.valor)}>
                    <Plus className="size-4" />
                  </BotonIcono>
                )}
              </header>
              {col.eventos.length ? (
                <ul className="flex flex-col gap-2">
                  {col.eventos.map((e) => (
                    <TarjetaTarea
                      key={e.id}
                      evento={e}
                      enfoque={enfoque?.get(e.id)}
                      arrastrando={arrastrando === e.id}
                      onArrastrar={setArrastrando}
                      onAbrir={() => editor.editarEvento(e)}
                      onMover={(delta) => cambiar.mutate({ id: e.id, estado: ESTADOS[i + delta]!.valor })}
                      puedeIzquierda={i > 0}
                      puedeDerecha={i < ESTADOS.length - 1}
                    />
                  ))}
                </ul>
              ) : (
                <EstadoVacio titulo={busqueda || prioridad !== 'todas' ? 'Sin coincidencias' : col.vacio} />
              )}
              {col.valor === 'completada' && (
                <p className="mt-auto px-1 pt-3 text-xs text-texto-3">Se muestran las de los últimos {DIAS_COMPLETADAS_VISIBLES} días.</p>
              )}
            </section>
          ))}
        </div>
      )}
      {editor.dialogos}
    </div>
  )
}

interface PropsTarjeta {
  evento: Evento
  enfoque?: EnfoquePorEvento
  arrastrando: boolean
  onArrastrar: (id: string | null) => void
  onAbrir: () => void
  onMover: (delta: -1 | 1) => void
  puedeIzquierda: boolean
  puedeDerecha: boolean
}

function TarjetaTarea({ evento: e, enfoque, arrastrando, onArrastrar, onAbrir, onMover, puedeIzquierda, puedeDerecha }: PropsTarjeta) {
  const { enfocarEnEvento } = useEnfoque()
  const navegar = useNavigate()
  const vencida = e.fecha && e.fecha < hoyISO() && e.estado !== 'completada'
  const hechos = enfoque?.pomodoros ?? 0
  const meta = e.pomodoros_estimados

  return (
    <li
      draggable
      onDragStart={(ev) => {
        ev.dataTransfer.setData('text/plain', e.id)
        ev.dataTransfer.effectAllowed = 'move'
        onArrastrar(e.id)
      }}
      onDragEnd={() => onArrastrar(null)}
      className={cn(
        'group rounded-xl border border-borde bg-superficie p-3 shadow-sm transition-opacity',
        arrastrando && 'opacity-40',
        e.prioridad === 'alta' && e.estado !== 'completada' && 'border-l-4 border-l-tarea',
      )}
    >
      <button type="button" onClick={onAbrir} className="w-full text-left">
        <span className={cn('block text-sm font-medium', e.estado === 'completada' && 'text-texto-3 line-through')}>{e.titulo}</span>
        {e.notas && <span className="mt-0.5 line-clamp-2 block text-xs text-texto-2">{e.notas}</span>}
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {e.prioridad === 'alta' && e.estado !== 'completada' && <Insignia tono="tarea">★ Prioritaria</Insignia>}
        {e.prioridad === 'baja' && <Insignia>Baja</Insignia>}
        {e.contexto && <Insignia tono="junta">{ETIQUETA_CONTEXTO[e.contexto]}</Insignia>}
        {e.fecha && (
          <Insignia tono={vencida ? 'tarea' : 'neutro'}>
            <CalendarDays className="size-3" aria-hidden />
            {vencida ? 'Venció el ' : ''}
            {formatoDiaMes(e.fecha)}
          </Insignia>
        )}
      </div>
      {(hechos > 0 || meta) && (
        <div className="mt-2">
          <div className="flex justify-between text-xs text-texto-2">
            <span>
              {hechos}
              {meta ? ` de ${meta}` : ''} Pomodoros
            </span>
            {enfoque && enfoque.segundos > 0 && <span>{formatoDuracion(enfoque.segundos)}</span>}
          </div>
          {meta && (
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-hover" role="progressbar" aria-valuemin={0} aria-valuemax={meta} aria-valuenow={hechos} aria-label="Pomodoros completados">
              <div className="h-full rounded-full bg-acento" style={{ width: `${Math.min(100, (hechos / meta) * 100)}%` }} />
            </div>
          )}
        </div>
      )}
      <div className="mt-2 flex items-center justify-end gap-0.5 opacity-70 group-hover:opacity-100 focus-within:opacity-100">
        {e.estado !== 'completada' && (
          <BotonIcono
            etiqueta={`Enfocarme en "${e.titulo}"`}
            className="mr-auto size-8"
            onClick={() => {
              enfocarEnEvento(e.id)
              void navegar('/enfoque')
            }}
          >
            <Timer className="size-4" />
          </BotonIcono>
        )}
        {/* Alternativa al arrastre, accesible con teclado */}
        <BotonIcono etiqueta="Mover a la columna anterior" className="size-8" disabled={!puedeIzquierda} onClick={() => onMover(-1)}>
          <ChevronLeft className="size-4" />
        </BotonIcono>
        <BotonIcono etiqueta="Mover a la columna siguiente" className="size-8" disabled={!puedeDerecha} onClick={() => onMover(1)}>
          <ChevronRight className="size-4" />
        </BotonIcono>
      </div>
    </li>
  )
}
