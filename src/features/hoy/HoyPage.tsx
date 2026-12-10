import { useState } from 'react'
import { ArrowRight, CalendarPlus, Inbox, Pause, Play, Sparkles, Timer } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Boton, Cargando, EncabezadoPanel, EstadoVacio, MensajeError, Panel } from '@/components/ui'
import { hoyISO, sumarDias } from '@/lib/fechas'
import { formatoDiaMes, formatoDuracion, formatoFechaLarga, formatoReloj } from '@/lib/formato'
import { queryClient } from '@/lib/queryClient'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthProvider'
import { useRecibidos } from '@/features/compartir/api'
import { deEvento } from '@/features/calendario/ocurrencias'
import { useEditorOcurrencias } from '@/features/calendario/useEditorOcurrencias'
import { useOcurrencias } from '@/features/calendario/useOcurrencias'
import { useConstancia } from '@/features/constancia/api'
import { HabitoFila } from '@/features/constancia/HabitoFila'
import { MapaConstancia } from '@/features/constancia/MapaConstancia'
import { useHabitosConAvance } from '@/features/constancia/useHabitosConAvance'
import { NOMBRE_MODO, useEnfoque } from '@/features/enfoque/EnfoqueProvider'
import { useEnfoquePorEvento, useEventosTablero } from '@/features/eventos/api'
import { OcurrenciaFila } from '@/features/eventos/OcurrenciaFila'
import { ORDEN_PRIORIDAD } from '@/features/eventos/opciones'
import { usePerfil } from '@/features/perfil/api'

const SEMANAS_MAPA = 16

function saludo(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
}

/**
 * El centro de Krono: lo de hoy, en qué enfocarte y cómo va tu constancia.
 */
export function HoyPage() {
  const hoy = hoyISO()
  const { sesion } = useAuth()
  const { data: perfil } = usePerfil()
  const { mapa, cargando, error } = useOcurrencias(hoy, hoy)
  const { data: tablero } = useEventosTablero()
  const { data: enfoque } = useEnfoquePorEvento()
  const habitos = useHabitosConAvance()
  const constancia = useConstancia(sumarDias(hoy, -SEMANAS_MAPA * 7))
  const editor = useEditorOcurrencias()
  const { data: recibidos } = useRecibidos()
  const porResponder = (recibidos ?? []).filter((r) => r.estado === 'pendiente')

  const deHoy = mapa.get(hoy) ?? []
  const vencidas = (tablero ?? [])
    .filter((e) => e.fecha && e.fecha < hoy && e.estado !== 'completada')
    .map((e) => deEvento(e, e.fecha!))
  const habitosHoy = habitos.lista.filter((h) => h.programadoHoy)
  const constanciaHoy = constancia.data?.find((d) => d.fecha === hoy)
  const vacio = !cargando && !deHoy.length && !tablero?.length && !habitos.lista.length

  // Sugerencia de enfoque: la tarea abierta más prioritaria y más próxima
  const sugerida = [...(tablero ?? [])]
    .filter((e) => e.estado !== 'completada' && e.con_enfoque)
    .sort((a, b) => ORDEN_PRIORIDAD[a.prioridad] - ORDEN_PRIORIDAD[b.prioridad] || (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999'))[0]

  const nombre = perfil?.nombre ?? sesion?.user.user_metadata?.nombre

  return (
    <div className="flex flex-col gap-4">
      <header>
        <p className="text-sm text-texto-2">{formatoFechaLarga(hoy)}</p>
        <h1 className="font-display text-2xl font-semibold">
          {saludo()}
          {nombre ? `, ${nombre}` : ''}
        </h1>
      </header>

      {porResponder.length > 0 && (
        <Link to="/compartido" className="flex items-center gap-3 rounded-2xl border border-acento bg-seleccion px-4 py-3 text-sm hover:bg-hover">
          <Inbox className="size-5 shrink-0 text-acento-texto" aria-hidden />
          <span className="flex-1">
            {porResponder.length === 1
              ? `${porResponder[0]!.propietario_nombre} te compartió algo. Acéptalo o recházalo.`
              : `Tienes ${porResponder.length} cosas compartidas por responder.`}
          </span>
          <ArrowRight className="size-4 text-acento-texto" aria-hidden />
        </Link>
      )}

      {vacio && <BienvenidaDemo />}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel>
            <EncabezadoPanel
              titulo="Tu día"
              descripcion={
                constanciaHoy
                  ? `${formatoDuracion(constanciaHoy.minutos_enfoque * 60)} de enfoque · ${constanciaHoy.tareas_completadas} completadas`
                  : undefined
              }
              accion={
                <Boton tamano="sm" variante="secundario" icono={<CalendarPlus className="size-4" />} onClick={() => editor.nuevoEvento(hoy)}>
                  Agregar
                </Boton>
              }
            />
            {error && <MensajeError error={error} />}
            {cargando ? (
              <Cargando />
            ) : deHoy.length || vencidas.length ? (
              <ul className="-mx-2">
                {vencidas.map((o) => (
                  <OcurrenciaFila key={o.clave} o={o} onAbrir={editor.abrir} conFecha={`Venció el ${formatoDiaMes(o.fecha)}`} enfoque={o.origen.tipo === 'evento' ? enfoque?.get(o.origen.evento.id) : undefined} />
                ))}
                {deHoy.map((o) => (
                  <OcurrenciaFila key={o.clave} o={o} onAbrir={editor.abrir} enfoque={o.origen.tipo === 'evento' ? enfoque?.get(o.origen.evento.id) : undefined} />
                ))}
              </ul>
            ) : (
              <EstadoVacio titulo="Nada programado para hoy" descripcion="Un buen día para avanzar en tu tablero o cuidar tus hábitos." />
            )}
          </Panel>

          <Panel>
            <EncabezadoPanel
              titulo="Tu ritmo"
              accion={
                <Link to="/constancia" className="inline-flex items-center gap-1 text-sm text-acento-texto hover:underline">
                  Ver constancia <ArrowRight className="size-4" />
                </Link>
              }
            />
            <MapaConstancia datos={constancia.data ?? []} semanas={SEMANAS_MAPA} />
          </Panel>
        </div>

        <div className="flex flex-col gap-4">
          <TarjetaEnfoque sugerida={sugerida ?? null} />
          <Panel>
            <EncabezadoPanel
              titulo="Hábitos de hoy"
              accion={
                <Link to="/constancia" className="text-sm text-acento-texto hover:underline">
                  Gestionar
                </Link>
              }
            />
            {habitos.cargando ? (
              <Cargando />
            ) : habitosHoy.length ? (
              <ul className="-mx-2">
                {habitosHoy.map((h) => (
                  <HabitoFila key={h.habito.id} item={h} />
                ))}
              </ul>
            ) : (
              <EstadoVacio titulo="Hoy no toca ningún hábito" />
            )}
          </Panel>
        </div>
      </div>
      {editor.dialogos}
    </div>
  )
}

function TarjetaEnfoque({ sugerida }: { sugerida: { id: string; titulo: string } | null }) {
  const { estado, restantes, iniciar, pausar, enfocarEnEvento } = useEnfoque()
  const { data: tablero } = useEventosTablero()
  const navegar = useNavigate()
  const empezada = estado.inicioEn != null
  const vinculada = tablero?.find((e) => e.id === estado.vinculo.eventoId)

  return (
    <Panel className="bg-seleccion">
      <EncabezadoPanel titulo={empezada ? NOMBRE_MODO[estado.modo] : 'Enfoque'} />
      {empezada ? (
        <div className="flex items-center gap-4">
          <span className="font-display text-4xl font-semibold tabular">{formatoReloj(restantes)}</span>
          <Boton variante="secundario" icono={estado.corriendo ? <Pause className="size-4" /> : <Play className="size-4" />} onClick={estado.corriendo ? pausar : iniciar}>
            {estado.corriendo ? 'Pausar' : 'Continuar'}
          </Boton>
        </div>
      ) : sugerida ? (
        <p className="text-sm text-texto-2">
          Te sugerimos empezar por <strong className="text-texto">{sugerida.titulo}</strong>.
        </p>
      ) : (
        <p className="text-sm text-texto-2">Un Pomodoro de enfoque libre también suma a tu constancia.</p>
      )}
      {vinculada && empezada && <p className="mt-2 truncate text-sm text-texto-2">En: {vinculada.titulo}</p>}
      {!empezada && (
        <Boton
          className="mt-3 w-full"
          icono={<Timer className="size-4" />}
          onClick={() => {
            if (sugerida) enfocarEnEvento(sugerida.id)
            void navegar('/enfoque')
          }}
        >
          {sugerida ? 'Enfocarme en esto' : 'Ir al temporizador'}
        </Boton>
      )}
    </Panel>
  )
}

function BienvenidaDemo() {
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  return (
    <Panel className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
      <Sparkles className="size-6 shrink-0 text-acento-texto" aria-hidden />
      <div className="flex-1">
        <p className="font-medium">Tu cuenta está vacía</p>
        <p className="text-sm text-texto-2">Carga datos de ejemplo para ver cómo se conectan el calendario, el enfoque y tus hábitos.</p>
        {error && <MensajeError error={error} />}
      </div>
      <Boton
        disabled={cargando}
        onClick={async () => {
          setCargando(true)
          const { error: e } = await supabase.rpc('cargar_datos_demo')
          setCargando(false)
          if (e) return setError(new Error(e.message))
          await queryClient.invalidateQueries()
        }}
      >
        {cargando ? 'Cargando…' : 'Cargar ejemplo'}
      </Boton>
    </Panel>
  )
}
