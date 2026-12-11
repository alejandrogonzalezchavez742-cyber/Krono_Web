import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Flag,
  FolderOpen,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Timer,
  Trash2,
} from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { Boton, BotonIcono, Cargando, EstadoVacio, Insignia, MensajeError, Panel, Segmentado } from '@/components/ui'
import { cn } from '@/lib/cn'
import { aISO } from '@/lib/fechas'
import { formatoDiaMes, formatoDuracion, normalizar } from '@/lib/formato'
import { estadoLimite } from '@/lib/limite'
import type { EnfoquePorEvento, EstadoEvento, Evento, HistorialTarea, NotaCompartida, Prioridad, Recibido } from '@/types/database'
import { ETIQUETA_CONTEXTO } from '@/features/calendario/ocurrencias'
import { useEditorOcurrencias } from '@/features/calendario/useEditorOcurrencias'
import { useMoverTareaCompartida, useNotas, useNotasDeTablero, useRecibidos } from '@/features/compartir/api'
import { NotasCompartidas } from '@/features/compartir/NotasCompartidas'
import { CompartirDialogo } from '@/features/compartir/CompartirDialogo'
import { useEnfoque } from '@/features/enfoque/EnfoqueProvider'
import { Actividad, hace, ultimoCambioPorTarea, useNombreAutor } from '@/features/tableros/Actividad'
import { DIAS_PAPELERA, useEliminarTablero, useHistorial, usePapelera, useTableros, useTerminarTablero } from '@/features/tableros/api'
import { Papelera } from '@/features/tableros/Papelera'
import { TableroDialogo } from '@/features/tableros/TableroDialogo'
import { useCambiarEstado, useEliminarEvento, useEnfoquePorEvento, useEventosTablero, useOcultarEvento } from './api'
import { ESTADOS, ORDEN_PRIORIDAD } from './opciones'

type FiltroPrioridad = Prioridad | 'todas'
type TareaVisible = Pick<Evento, 'id' | 'titulo' | 'fecha' | 'hora' | 'contexto' | 'prioridad' | 'estado'> & Partial<Evento>

const LLAVE_SELECCION = 'krono-tablero-actual'

/** Re-renderiza cada minuto para que la cuenta regresiva avance. */
function useAhora(cadaMs = 60_000) {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setAhora(new Date()), cadaMs)
    return () => window.clearInterval(id)
  }, [cadaMs])
  return ahora
}

function ordenar<T extends TareaVisible>(lista: T[]): T[] {
  // Prioridad primero, luego lo que vence antes
  return [...lista].sort(
    (a, b) =>
      ORDEN_PRIORIDAD[a.prioridad] - ORDEN_PRIORIDAD[b.prioridad] ||
      `${a.fecha ?? '9999'}${a.hora ?? ''}`.localeCompare(`${b.fecha ?? '9999'}${b.hora ?? ''}`) ||
      a.titulo.localeCompare(b.titulo, 'es'),
  )
}

/**
 * Tableros Kanban. Cada tablero agrupa tareas; se puede marcar como
 * "Proyecto terminado" y compartir completo (la otra persona lo ve en
 * siempre actualizado; puede mover tarjetas, comentarlas y enfocarse en ellas).
 */
export function TableroPage() {
  const [params, setParams] = useSearchParams()
  const { data: tableros, isPending: cargandoTableros, error: errorTableros } = useTableros()
  const { data: recibidos } = useRecibidos()
  const compartidos = useMemo(
    () => (recibidos ?? []).filter((r): r is Extract<Recibido, { tipo: 'tablero' }> => r.tipo === 'tablero' && r.estado === 'aceptado' && !!r.datos),
    [recibidos],
  )

  const idCompartido = params.get('compartido')
  const [idPropio, setIdPropio] = useState<string | null>(() => params.get('tablero') ?? localStorage.getItem(LLAVE_SELECCION))
  const tablero = tableros?.find((t) => t.id === idPropio) ?? tableros?.find((t) => !t.terminado) ?? tableros?.[0] ?? null
  const compartido = idCompartido ? compartidos.find((c) => c.id === idCompartido) : null

  function elegir(valor: string) {
    if (valor.startsWith('c:')) {
      setParams({ compartido: valor.slice(2) })
    } else {
      setIdPropio(valor)
      localStorage.setItem(LLAVE_SELECCION, valor)
      setParams({})
    }
  }

  const [editandoTablero, setEditandoTablero] = useState<'nuevo' | 'renombrar' | null>(null)
  const [compartiendo, setCompartiendo] = useState(false)
  const [verPapelera, setVerPapelera] = useState(false)
  const { data: papelera } = usePapelera()
  const terminar = useTerminarTablero()
  const eliminarTablero = useEliminarTablero()
  const { data: eventos } = useEventosTablero()
  const tareasDelTablero = (eventos ?? []).filter((e) => e.tablero_id === tablero?.id)

  if (cargandoTableros) return <Cargando />

  const valorSelector = compartido ? `c:${compartido.id}` : (tablero?.id ?? '')
  const activos = (tableros ?? []).filter((t) => !t.terminado)
  const terminados = (tableros ?? []).filter((t) => t.terminado)

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="font-display text-xl font-semibold">Tablero</h1>
        {(tableros?.length || compartidos.length) ? (
          <label className="mr-auto">
            <span className="sr-only">Tablero</span>
            <select
              value={valorSelector}
              onChange={(e) => elegir(e.target.value)}
              className="h-9 max-w-64 rounded-lg border border-borde bg-superficie px-3 text-sm font-medium focus:border-acento focus:outline-none"
            >
              {activos.length > 0 && (
                <optgroup label="Mis tableros">
                  {activos.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </optgroup>
              )}
              {terminados.length > 0 && (
                <optgroup label="Proyectos terminados">
                  {terminados.map((t) => (
                    <option key={t.id} value={t.id}>
                      🏁 {t.nombre}
                    </option>
                  ))}
                </optgroup>
              )}
              {compartidos.length > 0 && (
                <optgroup label="Compartidos conmigo">
                  {compartidos.map((c) => (
                    <option key={c.id} value={`c:${c.id}`}>
                      {c.datos!.terminado ? '🏁 ' : ''}
                      {c.datos!.nombre} · de {c.propietario_nombre}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
        ) : (
          <span className="mr-auto" />
        )}
        {!!papelera?.length && (
          <Boton variante="fantasma" icono={<Trash2 className="size-4" />} onClick={() => setVerPapelera(true)}>
            Papelera ({papelera.length})
          </Boton>
        )}
        <Boton variante="secundario" icono={<Plus className="size-4" />} onClick={() => setEditandoTablero('nuevo')}>
          Nuevo tablero
        </Boton>
      </header>

      {errorTableros && <MensajeError error={errorTableros} />}

      {compartido ? (
        <TableroCompartido recibido={compartido} />
      ) : !tablero ? (
        <Panel>
          <EstadoVacio
            icono={<FolderOpen className="size-8" />}
            titulo="Crea tu primer tablero"
            descripcion="Un tablero por proyecto: Trabajo, Casa, una mudanza… Cada uno con sus tareas por hacer, en progreso y completadas."
            accion={<Boton onClick={() => setEditandoTablero('nuevo')}>Crear tablero</Boton>}
          />
        </Panel>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1">
            <h2 className="mr-2 font-display text-lg font-semibold">{tablero.nombre}</h2>
            <BotonIcono etiqueta="Renombrar tablero" onClick={() => setEditandoTablero('renombrar')}>
              <Pencil className="size-4" />
            </BotonIcono>
            <BotonIcono etiqueta="Compartir el tablero completo" onClick={() => setCompartiendo(true)}>
              <Share2 className="size-4" />
            </BotonIcono>
            <BotonIcono
              etiqueta={`Eliminar el tablero ${tablero.nombre}`}
              onClick={() =>
                confirm(
                  `¿Mandar "${tablero.nombre}" y sus ${tareasDelTablero.length} tareas a la papelera?

` +
                    `Podrás restaurarlo durante ${DIAS_PAPELERA} días; después se borrará para siempre. ` +
                    'Mientras tanto sus tareas no aparecen en tu calendario y, si lo compartiste, dejará de verse.',
                ) && eliminarTablero.mutate(tablero.id, { onSuccess: () => setIdPropio(null) })
              }
            >
              <Trash2 className="size-4" />
            </BotonIcono>
            <span className="flex-1" />
            {!tablero.terminado && (
              <Boton
                variante="secundario"
                tamano="sm"
                icono={<Flag className="size-4" />}
                disabled={terminar.isPending}
                onClick={() => {
                  const pendientes = tareasDelTablero.filter((e) => e.estado !== 'completada').length
                  const aviso = pendientes
                    ? `

Quedan ${pendientes} ${pendientes === 1 ? 'tarea sin completar; seguirá' : 'tareas sin completar; seguirán'} en tu calendario y con su fecha límite.`
                    : ''
                  if (confirm(`¿Marcar "${tablero.nombre}" como proyecto terminado?${aviso}`)) terminar.mutate({ id: tablero.id, terminado: true })
                }}
              >
                Proyecto terminado
              </Boton>
            )}
          </div>

          {tablero.terminado && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-pago bg-pago-tinte px-4 py-3 text-sm text-pago-texto">
              <Flag className="size-5 shrink-0" aria-hidden />
              <p className="flex-1">
                <strong className="font-semibold">Proyecto terminado</strong>
                {tablero.terminado_en && ` el ${formatoDiaMes(aISO(new Date(tablero.terminado_en)))}`}. Puedes seguir consultándolo o reabrirlo.
              </p>
              <Boton
                variante="secundario"
                tamano="sm"
                icono={<RotateCcw className="size-4" />}
                onClick={() => terminar.mutate({ id: tablero.id, terminado: false })}
              >
                Reabrir
              </Boton>
            </div>
          )}

          <TableroPropio tableroId={tablero.id} tareas={tareasDelTablero} />

          <CompartirDialogo
            abierto={compartiendo}
            onCerrar={() => setCompartiendo(false)}
            tipo="tablero"
            recursoId={tablero.id}
            nombre={`Tablero ${tablero.nombre}`}
          />
        </>
      )}

      {(terminar.error || eliminarTablero.error) && <MensajeError error={terminar.error ?? eliminarTablero.error} />}

      <Papelera
        abierto={verPapelera}
        onCerrar={() => setVerPapelera(false)}
        onRestaurado={(id) => {
          setVerPapelera(false)
          elegir(id)
        }}
      />
      <TableroDialogo
        abierto={editandoTablero !== null}
        tablero={editandoTablero === 'renombrar' ? tablero : null}
        onCerrar={() => setEditandoTablero(null)}
        onGuardado={(t) => elegir(t.id)}
      />
    </div>
  )
}

/** Búsqueda y filtro por prioridad, comunes a ambos tipos de tablero. */
function useFiltros() {
  const [busqueda, setBusqueda] = useState('')
  const [prioridad, setPrioridad] = useState<FiltroPrioridad>('todas')
  const pasa = (e: TareaVisible) => {
    const q = normalizar(busqueda.trim())
    return (prioridad === 'todas' || e.prioridad === prioridad) && (!q || normalizar(`${e.titulo} ${e.notas ?? ''}`).includes(q))
  }
  const controles = (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative">
        <span className="sr-only">Buscar tareas</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-3" aria-hidden />
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar…"
          className="h-9 w-48 rounded-lg border border-borde bg-superficie pr-3 pl-9 text-sm focus:border-acento focus:outline-none"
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
    </div>
  )
  return { pasa, controles, filtrando: !!busqueda || prioridad !== 'todas' }
}

function TableroPropio({ tableroId, tareas }: { tableroId: string; tareas: Evento[] }) {
  const { data: enfoque } = useEnfoquePorEvento()
  const cambiar = useCambiarEstado()
  const editor = useEditorOcurrencias()
  const { pasa, controles, filtrando } = useFiltros()
  const { data: historial } = useHistorial(tableroId)
  const ultimos = useMemo(() => ultimoCambioPorTarea(historial), [historial])
  // Notas que dejaron en mis tarjetas quienes recibieron el tablero
  const { data: notas } = useNotasDeTablero(tableroId, tareas.map((e) => e.id))
  const notasPorTarea = useMemo(() => agrupar(notas), [notas])
  const [mostrarOcultas, setMostrarOcultas] = useState(false)
  const [arrastrando, setArrastrando] = useState<string | null>(null)
  const [destino, setDestino] = useState<EstadoEvento | null>(null)
  const ahora = useAhora()

  const ocultas = tareas.filter((e) => e.oculta).length
  const columnas = ESTADOS.map((s) => ({
    ...s,
    tareas: ordenar(tareas.filter((e) => e.estado === s.valor && pasa(e) && (mostrarOcultas || !e.oculta))),
  }))

  function soltar(ev: DragEvent, estado: EstadoEvento) {
    ev.preventDefault()
    const id = ev.dataTransfer.getData('text/plain')
    setDestino(null)
    setArrastrando(null)
    const e = tareas.find((x) => x.id === id)
    if (e && e.estado !== estado) cambiar.mutate({ id, estado })
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {controles}
        <span className="flex-1" />
        <Boton icono={<Plus className="size-4" />} onClick={() => editor.nuevoEvento(null, 'por_hacer', tableroId)}>
          Nueva tarea
        </Boton>
      </div>
      {cambiar.error && <MensajeError error={cambiar.error} />}

      <div className="grid gap-4 lg:grid-cols-3">
        {columnas.map((col, i) => (
          <Columna
            key={col.valor}
            id={col.valor}
            titulo={col.etiqueta}
            cuenta={col.tareas.length}
            resaltada={destino === col.valor}
            onDragOver={(ev) => {
              ev.preventDefault()
              setDestino(col.valor)
            }}
            onDragLeave={() => setDestino(null)}
            onDrop={(ev) => soltar(ev, col.valor)}
            accion={
              col.valor === 'completada' ? (
                ocultas > 0 && (
                  <button
                    type="button"
                    onClick={() => setMostrarOcultas(!mostrarOcultas)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-texto-2 hover:bg-hover hover:text-texto"
                    aria-pressed={mostrarOcultas}
                  >
                    {mostrarOcultas ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    {mostrarOcultas ? 'Esconder ocultas' : `Mostrar ocultas (${ocultas})`}
                  </button>
                )
              ) : (
                <BotonIcono etiqueta={`Agregar en ${col.etiqueta}`} onClick={() => editor.nuevoEvento(null, col.valor, tableroId)}>
                  <Plus className="size-4" />
                </BotonIcono>
              )
            }
          >
            {col.tareas.length ? (
              <ul className="flex flex-col gap-2">
                {col.tareas.map((e) => (
                  <TarjetaTarea
                    key={e.id}
                    evento={e}
                    ahora={ahora}
                    cambio={ultimos.get(e.id)}
                    notas={notasPorTarea.get(e.id)}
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
              <EstadoVacio titulo={filtrando ? 'Sin coincidencias' : col.vacio} />
            )}
          </Columna>
        ))}
      </div>
      <Actividad historial={historial} />
      {editor.dialogos}
    </>
  )
}

function TableroCompartido({ recibido }: { recibido: Extract<Recibido, { tipo: 'tablero' }> }) {
  const { pasa, controles, filtrando } = useFiltros()
  const ahora = useAhora()
  const datos = recibido.datos!
  const { data: historial } = useHistorial(datos.tablero_id)
  const ultimos = useMemo(() => ultimoCambioPorTarea(historial), [historial])
  const { data: notas } = useNotas(recibido.id)
  const notasPorTarea = useMemo(() => agrupar(notas), [notas])
  const mover = useMoverTareaCompartida()
  const [arrastrando, setArrastrando] = useState<string | null>(null)
  const [destino, setDestino] = useState<EstadoEvento | null>(null)
  // En un proyecto terminado ya no se mueve nada
  const puedeMover = !datos.terminado

  function soltar(ev: DragEvent, estado: EstadoEvento) {
    ev.preventDefault()
    const id = ev.dataTransfer.getData('text/plain')
    setDestino(null)
    setArrastrando(null)
    const e = datos.tareas.find((x) => x.id === id)
    if (e && e.estado !== estado) mover.mutate({ compartidoId: recibido.id, eventoId: id, estado })
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-acento bg-seleccion px-4 py-3 text-sm">
        <Share2 className="size-5 shrink-0 text-acento-texto" aria-hidden />
        <p className="flex-1">
          <strong className="font-semibold">{datos.nombre}</strong>, tablero de {recibido.propietario_nombre}.{' '}
          {datos.terminado
            ? 'El proyecto está terminado: ya solo se puede consultar.'
            : `Puedes mover las tarjetas, dejarles notas cortas y enfocarte en ellas. Solo ${recibido.propietario_nombre} las crea, edita o elimina.`}
        </p>
      </div>
      {datos.terminado && (
        <div className="flex items-center gap-3 rounded-2xl border border-pago bg-pago-tinte px-4 py-3 text-sm text-pago-texto">
          <Flag className="size-5 shrink-0" aria-hidden />
          <strong className="font-semibold">Proyecto terminado</strong>
        </div>
      )}
      {controles}
      {mover.error && <MensajeError error={mover.error} />}
      <div className="grid gap-4 lg:grid-cols-3">
        {ESTADOS.map((col, i) => {
          const tareas = ordenar(datos.tareas.filter((e) => e.estado === col.valor && pasa(e)))
          return (
            <Columna
              key={col.valor}
              id={`c-${col.valor}`}
              titulo={col.etiqueta}
              cuenta={tareas.length}
              resaltada={destino === col.valor}
              {...(puedeMover && {
                onDragOver: (ev: DragEvent) => {
                  ev.preventDefault()
                  setDestino(col.valor)
                },
                onDragLeave: () => setDestino(null),
                onDrop: (ev: DragEvent) => soltar(ev, col.valor),
              })}
            >
              {tareas.length ? (
                <ul className="flex flex-col gap-2">
                  {tareas.map((e) => (
                    <TarjetaCompartida
                      key={e.id}
                      tarea={e}
                      compartidoId={recibido.id}
                      de={recibido.propietario_nombre}
                      soloConsulta={datos.terminado}
                      ahora={ahora}
                      cambio={ultimos.get(e.id)}
                      cuantasNotas={notasPorTarea.get(e.id)?.length ?? 0}
                      moviendo={mover.isPending}
                      arrastrando={arrastrando === e.id}
                      onArrastrar={setArrastrando}
                      onMover={(delta) => mover.mutate({ compartidoId: recibido.id, eventoId: e.id, estado: ESTADOS[i + delta]!.valor })}
                      puedeIzquierda={i > 0}
                      puedeDerecha={i < ESTADOS.length - 1}
                    />
                  ))}
                </ul>
              ) : (
                <EstadoVacio titulo={filtrando ? 'Sin coincidencias' : 'Nada aquí'} />
              )}
            </Columna>
          )
        })}
      </div>
      <Actividad historial={historial} />
    </>
  )
}

function agrupar(notas: NotaCompartida[] | null | undefined): Map<string, NotaCompartida[]> {
  const mapa = new Map<string, NotaCompartida[]>()
  for (const n of notas ?? []) {
    if (!n.evento_id) continue
    mapa.set(n.evento_id, [...(mapa.get(n.evento_id) ?? []), n])
  }
  return mapa
}

interface PropsTarjetaCompartida {
  tarea: NonNullable<Extract<Recibido, { tipo: 'tablero' }>['datos']>['tareas'][number]
  compartidoId: string
  de: string
  soloConsulta: boolean
  ahora: Date
  cambio?: HistorialTarea
  cuantasNotas: number
  moviendo: boolean
  arrastrando: boolean
  onArrastrar: (id: string | null) => void
  onMover: (delta: -1 | 1) => void
  puedeIzquierda: boolean
  puedeDerecha: boolean
}

/** Tarjeta de un tablero que me compartieron: la puedo mover, comentar y enfocar. */
function TarjetaCompartida(p: PropsTarjetaCompartida) {
  const { tarea: e } = p
  const { enfocarEnCompartido } = useEnfoque()
  const navegar = useNavigate()
  const [verNotas, setVerNotas] = useState(false)
  const completada = e.estado === 'completada'

  return (
    <li
      draggable={!p.soloConsulta}
      onDragStart={(ev) => {
        ev.dataTransfer.setData('text/plain', e.id)
        ev.dataTransfer.effectAllowed = 'move'
        p.onArrastrar(e.id)
      }}
      onDragEnd={() => p.onArrastrar(null)}
      className={cn(
        'group rounded-xl border border-borde bg-superficie p-3 shadow-sm transition-opacity',
        !p.soloConsulta && 'cursor-grab active:cursor-grabbing',
        p.arrastrando && 'opacity-40',
        e.prioridad === 'alta' && !completada && 'border-l-4 border-l-tarea',
      )}
    >
      <ContenidoTarjeta e={e} ahora={p.ahora} />
      <UltimoCambio cambio={p.cambio} />
      {verNotas && (
        <div className="mt-2">
          <NotasCompartidas compartidoId={p.compartidoId} eventoId={e.id} puedeEscribir={!p.soloConsulta} />
        </div>
      )}
      <div className="mt-2 flex items-center justify-end gap-0.5 opacity-70 group-hover:opacity-100 focus-within:opacity-100">
        <BotonIcono
          etiqueta={`${verNotas ? 'Esconder' : 'Ver'} notas de "${e.titulo}"${p.cuantasNotas ? ` (${p.cuantasNotas})` : ''}`}
          className="size-8 w-auto gap-1 px-1.5"
          aria-pressed={verNotas}
          onClick={() => setVerNotas(!verNotas)}
        >
          <MessageSquare className="size-4" />
          {p.cuantasNotas > 0 && <span className="text-xs tabular">{p.cuantasNotas}</span>}
        </BotonIcono>
        {e.con_enfoque && !completada && !p.soloConsulta && (
          <BotonIcono
            etiqueta={`Enfocarme en "${e.titulo}" (de ${p.de})`}
            className="size-8"
            onClick={() => {
              enfocarEnCompartido(p.compartidoId, e.id)
              void navegar('/enfoque')
            }}
          >
            <Timer className="size-4" />
          </BotonIcono>
        )}
        <span className="flex-1" />
        {!p.soloConsulta && (
          <>
            <BotonIcono etiqueta="Mover a la columna anterior" className="size-8" disabled={!p.puedeIzquierda || p.moviendo} onClick={() => p.onMover(-1)}>
              <ChevronLeft className="size-4" />
            </BotonIcono>
            <BotonIcono etiqueta="Mover a la columna siguiente" className="size-8" disabled={!p.puedeDerecha || p.moviendo} onClick={() => p.onMover(1)}>
              <ChevronRight className="size-4" />
            </BotonIcono>
          </>
        )}
      </div>
    </li>
  )
}

/** Notas de quienes recibieron el tablero, en mi propia tarjeta. */
function NotasRecibidas({ notas }: { notas: NotaCompartida[] }) {
  const [todas, setTodas] = useState(false)
  const visibles = todas ? notas : notas.slice(-2)
  return (
    <div className="mt-2 flex flex-col gap-1">
      {notas.length > 2 && (
        <button type="button" onClick={() => setTodas(!todas)} className="self-start text-[11px] text-acento-texto hover:underline">
          {todas ? 'Ver menos' : `Ver las ${notas.length} notas`}
        </button>
      )}
      {visibles.map((n) => (
        <p key={n.id} className="flex items-start gap-1.5 rounded-lg bg-panel px-2 py-1 text-xs">
          <MessageSquare className="mt-0.5 size-3 shrink-0 text-texto-3" aria-hidden />
          <span className="min-w-0 break-words">
            <strong className="font-semibold">{n.autor_nombre ?? 'Alguien'}:</strong> {n.texto}
          </span>
        </p>
      ))}
    </div>
  )
}

/** "✎ Tú · hace 5 min": quién tocó la tarjeta por última vez. */
function UltimoCambio({ cambio }: { cambio?: HistorialTarea }) {
  const autor = useNombreAutor()
  if (!cambio) return null
  return (
    <p className="mt-2 flex items-center gap-1 text-[11px] text-texto-3" title={`${cambio.accion}${cambio.detalle ? `: ${cambio.detalle}` : ''}`}>
      <Pencil className="size-3" aria-hidden />
      {autor(cambio)} · {hace(cambio.creado_en)}
    </p>
  )
}

interface PropsColumna {
  id: string
  titulo: string
  cuenta: number
  accion?: ReactNode
  resaltada?: boolean
  children: ReactNode
  onDragOver?: (e: DragEvent) => void
  onDragLeave?: () => void
  onDrop?: (e: DragEvent) => void
}

function Columna({ id, titulo, cuenta, accion, resaltada, children, ...arrastre }: PropsColumna) {
  return (
    <section
      aria-labelledby={`col-${id}`}
      {...arrastre}
      className={cn('flex min-h-48 flex-col rounded-2xl border bg-panel p-3 transition-colors', resaltada ? 'border-acento bg-seleccion' : 'border-borde')}
    >
      <header className="mb-2 flex min-h-9 items-center justify-between gap-2 px-1">
        <h3 id={`col-${id}`} className="text-sm font-semibold">
          {titulo} <span className="ml-1 font-normal text-texto-2">{cuenta}</span>
        </h3>
        {accion}
      </header>
      {children}
    </section>
  )
}

/** Título, notas, insignias y fecha límite: lo que se ve igual en tableros propios y compartidos. */
function ContenidoTarjeta({ e, ahora }: { e: TareaVisible; ahora: Date }) {
  const completada = e.estado === 'completada'
  const limite = e.fecha ? estadoLimite(e.fecha, e.hora, ahora) : null
  return (
    <>
      <span className={cn('block text-sm font-medium', completada && 'text-texto-3 line-through')}>{e.titulo}</span>
      {e.notas && <span className="mt-0.5 line-clamp-2 block text-xs text-texto-2">{e.notas}</span>}
      <span className="mt-2 flex flex-wrap items-center gap-1.5">
        {e.prioridad === 'alta' && !completada && <Insignia tono="tarea">★ Prioritaria</Insignia>}
        {e.prioridad === 'baja' && <Insignia>Baja</Insignia>}
        {e.contexto && <Insignia tono="junta">{ETIQUETA_CONTEXTO[e.contexto]}</Insignia>}
        {limite &&
          (completada ? (
            <Insignia>
              <Clock className="size-3" aria-hidden />
              {limite.cuando}
            </Insignia>
          ) : (
            <Insignia tono={limite.vencida ? 'tarea' : limite.urgente ? 'corte' : 'neutro'}>
              <Clock className="size-3" aria-hidden />
              {limite.cuando} · {limite.texto}
            </Insignia>
          ))}
      </span>
    </>
  )
}

interface PropsTarjeta {
  evento: Evento
  ahora: Date
  cambio?: HistorialTarea
  notas?: NotaCompartida[]
  enfoque?: EnfoquePorEvento
  arrastrando: boolean
  onArrastrar: (id: string | null) => void
  onAbrir: () => void
  onMover: (delta: -1 | 1) => void
  puedeIzquierda: boolean
  puedeDerecha: boolean
}

function TarjetaTarea({ evento: e, ahora, cambio, notas, enfoque, arrastrando, onArrastrar, onAbrir, onMover, puedeIzquierda, puedeDerecha }: PropsTarjeta) {
  const { enfocarEnEvento } = useEnfoque()
  const navegar = useNavigate()
  const ocultar = useOcultarEvento()
  const eliminar = useEliminarEvento()
  const completada = e.estado === 'completada'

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
        e.oculta && 'border-dashed opacity-60',
        e.prioridad === 'alta' && !completada && 'border-l-4 border-l-tarea',
      )}
    >
      <button type="button" onClick={onAbrir} className="w-full text-left">
        <ContenidoTarjeta e={e} ahora={ahora} />
      </button>
      {e.con_enfoque && enfoque && enfoque.segundos > 0 && (
        <p className="mt-2 flex items-center gap-1 text-xs text-acento-texto">
          <Timer className="size-3" aria-hidden />
          {formatoDuracion(enfoque.segundos)} de enfoque
        </p>
      )}
      {!!notas?.length && <NotasRecibidas notas={notas} />}
      <UltimoCambio cambio={cambio} />
      <div className="mt-2 flex items-center justify-end gap-0.5 opacity-70 group-hover:opacity-100 focus-within:opacity-100">
        {e.con_enfoque && !completada && (
          <BotonIcono
            etiqueta={`Enfocarme en "${e.titulo}"`}
            className="size-8"
            onClick={() => {
              enfocarEnEvento(e.id)
              void navegar('/enfoque')
            }}
          >
            <Timer className="size-4" />
          </BotonIcono>
        )}
        {completada && (
          <>
            <BotonIcono
              etiqueta={e.oculta ? `Mostrar "${e.titulo}"` : `Ocultar "${e.titulo}"`}
              className="size-8"
              disabled={ocultar.isPending}
              onClick={() => ocultar.mutate({ id: e.id, oculta: !e.oculta })}
            >
              {e.oculta ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            </BotonIcono>
            <BotonIcono
              etiqueta={`Eliminar "${e.titulo}"`}
              className="size-8 hover:text-tarea-texto"
              disabled={eliminar.isPending}
              onClick={() => confirm(`¿Eliminar "${e.titulo}"? Su tiempo de enfoque se conserva en tu constancia.`) && eliminar.mutate(e.id)}
            >
              <Trash2 className="size-4" />
            </BotonIcono>
          </>
        )}
        <span className="flex-1" />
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
