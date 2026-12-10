import { useState, type FormEvent } from 'react'
import { Pause, Play, RotateCcw, Settings2, SkipForward } from 'lucide-react'
import { Boton, BotonIcono, CampoSelector, CampoTexto, Dialogo, EncabezadoPanel, EstadoVacio, MensajeError, Panel, Segmentado } from '@/components/ui'
import { cn } from '@/lib/cn'
import { formatoDuracion, formatoReloj } from '@/lib/formato'
import { pedirPermisoNotificaciones } from '@/lib/notificaciones'
import type { TipoSesion } from '@/types/database'
import { useAceptados } from '@/features/compartir/api'
import { useHabitos } from '@/features/constancia/api'
import { useCambiarEstado, useEventosTablero } from '@/features/eventos/api'
import { useActualizarPerfil } from '@/features/perfil/api'
import { useSesionesRecientes } from './api'
import { NOMBRE_MODO, useEnfoque } from './EnfoqueProvider'
import { MAXIMO_MINUTOS, MINIMO_MINUTOS, SIN_VINCULO } from './pomodoro'

const MENSAJE: Record<TipoSesion, string> = {
  enfoque: 'Sumérgete en lo que importa.',
  descanso_corto: '¿Qué tal un respiro? Haz una pausa corta.',
  descanso_largo: 'Hora de volver a la superficie. Haz una pausa larga.',
}

export function EnfoquePage() {
  const p = useEnfoque()
  const { estado, restantes } = p
  const { data: eventos } = useEventosTablero()
  const { data: habitos } = useHabitos()
  const { data: sesiones } = useSesionesRecientes()
  const { data: aceptados } = useAceptados()
  // Tareas sueltas que me compartieron y tarjetas con enfoque de tableros compartidos
  const tareasCompartidas = (aceptados ?? []).flatMap((r) => {
    if (r.tipo === 'evento' && r.datos && r.datos.estado !== 'completada') return [{ valor: `c:${r.id}`, titulo: r.datos.titulo, de: r.propietario_nombre }]
    if (r.tipo === 'tablero' && r.datos && !r.datos.terminado)
      return r.datos.tareas
        .filter((t) => t.con_enfoque && t.estado !== 'completada')
        .map((t) => ({ valor: `t:${r.id}:${t.id}`, titulo: t.titulo, de: `${r.propietario_nombre} · ${r.datos!.nombre}` }))
    return []
  })
  const cambiarEstado = useCambiarEstado()
  const [ajustes, setAjustes] = useState(false)

  // El enfoque es opcional: solo las tareas que lo usan aparecen aquí
  const abiertas = (eventos ?? []).filter((e) => e.estado !== 'completada' && e.con_enfoque)
  const habitosConEnfoque = (habitos ?? []).filter((h) => h.minutos_enfoque_meta != null)
  const { eventoId, habitoId, compartidoId, tareaCompartidaId } = estado.vinculo
  const valorVinculo = eventoId
    ? `e:${eventoId}`
    : habitoId
      ? `h:${habitoId}`
      : compartidoId
        ? tareaCompartidaId
          ? `t:${compartidoId}:${tareaCompartidaId}`
          : `c:${compartidoId}`
        : ''
  const porConfirmar = p.eventoPorConfirmar ? eventos?.find((e) => e.id === p.eventoPorConfirmar) : null
  const progreso = estado.planeados ? 1 - restantes / estado.planeados : 0
  const segundosHoy = (sesiones ?? []).reduce((s, x) => s + x.segundos_reales, 0)
  const empezada = estado.inicioEn != null
  // En enfoque: el que está en curso. En descanso: el que se acaba de cerrar.
  const enCiclo = estado.enfoquesCompletados % p.duraciones.ciclo
  const numeroEnCiclo = estado.modo === 'enfoque' ? enCiclo + 1 : enCiclo || p.duraciones.ciclo

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel className="flex flex-col items-center gap-6 py-8">
        <Segmentado
          etiqueta="Modo del temporizador"
          valor={estado.modo}
          onCambio={(m) => (!empezada || confirm('¿Cambiar de modo? Se guardará lo que llevas.')) && p.cambiarModo(m)}
          opciones={(Object.keys(NOMBRE_MODO) as TipoSesion[]).map((m) => ({ valor: m, etiqueta: NOMBRE_MODO[m] }))}
        />

        <p className="text-center text-texto-2">{MENSAJE[estado.modo]}</p>

        <Anillo progreso={progreso} modo={estado.modo}>
          <span className="tabular font-display text-6xl font-semibold sm:text-7xl" aria-live="off">
            {formatoReloj(restantes)}
          </span>
          <span className="mt-1 text-sm text-texto-2">
            Pomodoro {numeroEnCiclo} de {p.duraciones.ciclo}
          </span>
        </Anillo>

        <DuracionLibre
          minutos={Math.round(estado.planeados / 60)}
          bloqueada={empezada}
          onCambio={p.fijarDuracion}
        />

        <div className="flex items-center gap-3">
          <BotonIcono etiqueta="Reiniciar" onClick={p.reiniciar} disabled={!empezada}>
            <RotateCcw className="size-5" />
          </BotonIcono>
          <Boton
            className="h-12 min-w-40 rounded-full text-base"
            icono={estado.corriendo ? <Pause className="size-5" /> : <Play className="size-5" />}
            onClick={() => {
              void pedirPermisoNotificaciones()
              if (estado.corriendo) p.pausar()
              else p.iniciar()
            }}
          >
            {estado.corriendo ? 'Pausar' : empezada ? 'Continuar' : 'Comenzar'}
          </Boton>
          <BotonIcono etiqueta="Terminar y pasar al siguiente" onClick={p.terminar}>
            <SkipForward className="size-5" />
          </BotonIcono>
        </div>

        {estado.modo === 'enfoque' && (
          <CampoSelector
            etiqueta="¿En qué te enfocas?"
            envolturaClassName="w-full max-w-sm"
            value={valorVinculo}
            onChange={(e) => {
              const v = e.target.value
              const [tipo, id = null, tarea = null] = v.split(':')
              p.vincular({
                eventoId: tipo === 'e' ? id : null,
                habitoId: tipo === 'h' ? id : null,
                compartidoId: tipo === 'c' || tipo === 't' ? id : null,
                tareaCompartidaId: tipo === 't' ? tarea : null,
              })
            }}
            ayuda="El tiempo se suma a la tarea o al hábito y a tu constancia del día. En tareas compartidas, avisamos a quien te la mandó."
          >
            <option value="">Enfoque libre</option>
            {abiertas.length > 0 && (
              <optgroup label="Tareas">
                {abiertas.map((e) => (
                  <option key={e.id} value={`e:${e.id}`}>
                    {e.prioridad === 'alta' ? '★ ' : ''}
                    {e.titulo}
                  </option>
                ))}
              </optgroup>
            )}
            {tareasCompartidas.length > 0 && (
              <optgroup label="Compartidas conmigo">
                {tareasCompartidas.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.titulo} · de {t.de}
                  </option>
                ))}
              </optgroup>
            )}
            {habitosConEnfoque.length > 0 && (
              <optgroup label="Hábitos con meta de enfoque">
                {habitosConEnfoque.map((h) => (
                  <option key={h.id} value={`h:${h.id}`}>
                    {h.nombre} · {h.minutos_enfoque_meta} min
                  </option>
                ))}
              </optgroup>
            )}
          </CampoSelector>
        )}

        {p.avisoGuardado && (
          <div
            role={p.avisoGuardado.tipo === 'error' ? 'alert' : 'status'}
            className={cn(
              'flex w-full max-w-sm items-start gap-2 rounded-xl p-3 text-sm',
              p.avisoGuardado.tipo === 'error' ? 'bg-tarea-tinte text-tarea-texto' : 'bg-corte-tinte text-corte-texto',
            )}
          >
            <p className="flex-1">{p.avisoGuardado.texto}</p>
            <button type="button" onClick={p.descartarAvisoGuardado} aria-label="Cerrar aviso" className="opacity-70 hover:opacity-100">
              ×
            </button>
          </div>
        )}

        {porConfirmar && (
          <div role="status" className="flex w-full max-w-sm flex-col gap-3 rounded-xl bg-pago-tinte p-4 text-sm">
            <p className="text-pago-texto">
              Terminaste un Pomodoro en <strong>{porConfirmar.titulo}</strong>. ¿Ya quedó lista?
            </p>
            <div className="flex gap-2">
              <Boton
                tamano="sm"
                onClick={() => {
                  cambiarEstado.mutate({ id: porConfirmar.id, estado: 'completada' })
                  p.vincular(SIN_VINCULO)
                  p.descartarConfirmacion()
                }}
              >
                Sí, completarla
              </Boton>
              <Boton tamano="sm" variante="secundario" onClick={p.descartarConfirmacion}>
                Aún no
              </Boton>
            </div>
          </div>
        )}
      </Panel>

      <div className="flex flex-col gap-4">
        <Panel>
          <EncabezadoPanel
            titulo="Últimas 24 horas"
            descripcion={segundosHoy ? `${formatoDuracion(segundosHoy)} de enfoque` : undefined}
            accion={
              <BotonIcono etiqueta="Ajustar duraciones" onClick={() => setAjustes(true)}>
                <Settings2 className="size-4" />
              </BotonIcono>
            }
          />
          {sesiones?.length ? (
            <ul className="flex flex-col gap-2 text-sm">
              {sesiones.map((s) => {
                const tarea = s.evento_id ? eventos?.find((e) => e.id === s.evento_id) : null
                const habito = s.habito_id ? habitos?.find((h) => h.id === s.habito_id) : null
                const r = s.compartido_id ? aceptados?.find((x) => x.id === s.compartido_id) : null
                const compartida =
                  r?.tipo === 'evento' ? r.datos : r?.tipo === 'tablero' ? r.datos?.tareas.find((t) => t.id === s.tarea_compartida_id) : null
                return (
                  <li key={s.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{tarea?.titulo ?? habito?.nombre ?? compartida?.titulo ?? 'Enfoque libre'}</span>
                    <span className={cn('shrink-0 tabular text-texto-2', !s.completada && 'italic')}>
                      {formatoDuracion(s.segundos_reales)}
                      {!s.completada && ' · parcial'}
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EstadoVacio titulo="Aún no hay sesiones" descripcion="Tu primer Pomodoro aparecerá aquí." />
          )}
        </Panel>
      </div>

      <AjustesDialogo abierto={ajustes} onCerrar={() => setAjustes(false)} />
    </div>
  )
}

const ATAJOS = [10, 15, 25, 45, 60, 90]

/** Escribir cualquier duración (o elegir un atajo) antes de empezar. */
function DuracionLibre({ minutos, bloqueada, onCambio }: { minutos: number; bloqueada: boolean; onCambio: (m: number) => void }) {
  const [texto, setTexto] = useState(String(minutos))
  // Si cambia desde fuera (otro modo, atajo, ajustes), se refleja
  const [anterior, setAnterior] = useState(minutos)
  if (anterior !== minutos) {
    setAnterior(minutos)
    setTexto(String(minutos))
  }

  const aplicar = () => {
    const n = Number(texto)
    if (Number.isFinite(n) && n > 0) onCambio(n)
    else setTexto(String(minutos))
  }

  if (bloqueada) return null
  return (
    <div className="flex flex-col items-center gap-2">
      <label className="flex items-center gap-2 text-sm text-texto-2">
        Duración
        <input
          type="number"
          inputMode="numeric"
          min={MINIMO_MINUTOS}
          max={MAXIMO_MINUTOS}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={aplicar}
          onKeyDown={(e) => e.key === 'Enter' && aplicar()}
          className="h-9 w-20 rounded-lg border border-borde bg-superficie px-2 text-center text-base font-medium text-texto tabular focus:border-acento focus:outline-none"
        />
        min
      </label>
      <div className="flex flex-wrap justify-center gap-1" aria-label="Duraciones rápidas">
        {ATAJOS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onCambio(m)}
            aria-pressed={m === minutos}
            className={cn(
              'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
              m === minutos ? 'bg-acento text-sobre-acento' : 'bg-hover text-texto-2 hover:text-texto',
            )}
          >
            {m} min
          </button>
        ))}
      </div>
    </div>
  )
}

const COLOR_MODO: Record<TipoSesion, string> = {
  enfoque: 'text-acento',
  descanso_corto: 'text-pago',
  descanso_largo: 'text-cumple',
}

function Anillo({ progreso, modo, children }: { progreso: number; modo: TipoSesion; children: React.ReactNode }) {
  const r = 120
  const c = 2 * Math.PI * r
  return (
    <div className="relative grid size-72 place-items-center sm:size-80">
      <svg viewBox="0 0 260 260" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="130" cy="130" r={r} fill="none" strokeWidth="10" className="stroke-hover" />
        <circle
          cx="130"
          cy="130"
          r={r}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - progreso)}
          className={cn('transition-[stroke-dashoffset] duration-300 ease-linear', COLOR_MODO[modo])}
        />
      </svg>
      <div className="relative flex flex-col items-center">{children}</div>
    </div>
  )
}

function AjustesDialogo({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const { duraciones } = useEnfoque()
  const actualizar = useActualizarPerfil()
  return (
    <Dialogo abierto={abierto} onCerrar={onCerrar} titulo="Duraciones del Pomodoro">
      {abierto && (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            actualizar.mutate(
              {
                minutos_enfoque: Number(f.get('enfoque')),
                minutos_descanso_corto: Number(f.get('corto')),
                minutos_descanso_largo: Number(f.get('largo')),
                sesiones_por_ciclo: Number(f.get('ciclo')),
              },
              { onSuccess: onCerrar },
            )
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <CampoTexto etiqueta="Enfoque (min)" name="enfoque" type="number" min={1} max={180} required defaultValue={duraciones.enfoque} />
            <CampoTexto etiqueta="Pomodoros por ciclo" name="ciclo" type="number" min={2} max={12} required defaultValue={duraciones.ciclo} />
            <CampoTexto etiqueta="Descanso corto (min)" name="corto" type="number" min={1} max={60} required defaultValue={duraciones.descanso_corto} />
            <CampoTexto etiqueta="Descanso largo (min)" name="largo" type="number" min={1} max={90} required defaultValue={duraciones.descanso_largo} />
          </div>
          <p className="text-xs text-texto-2">Se aplican desde la próxima sesión y se guardan en tu cuenta.</p>
          {actualizar.error && <MensajeError error={actualizar.error} />}
          <div className="flex justify-end gap-2">
            <Boton variante="secundario" onClick={onCerrar}>
              Cancelar
            </Boton>
            <Boton type="submit" disabled={actualizar.isPending}>
              Guardar
            </Boton>
          </div>
        </form>
      )}
    </Dialogo>
  )
}
