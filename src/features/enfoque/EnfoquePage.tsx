import { useState, type FormEvent } from 'react'
import { Pause, Play, RotateCcw, Settings2, SkipForward } from 'lucide-react'
import { Boton, BotonIcono, CampoSelector, CampoTexto, Dialogo, EncabezadoPanel, EstadoVacio, MensajeError, Panel, Segmentado } from '@/components/ui'
import { cn } from '@/lib/cn'
import { formatoDuracion, formatoReloj } from '@/lib/formato'
import { pedirPermisoNotificaciones } from '@/lib/notificaciones'
import type { TipoSesion } from '@/types/database'
import { useHabitos } from '@/features/constancia/api'
import { useCambiarEstado, useEventosTablero } from '@/features/eventos/api'
import { useActualizarPerfil } from '@/features/perfil/api'
import { useSesionesRecientes } from './api'
import { NOMBRE_MODO, useEnfoque } from './EnfoqueProvider'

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
  const cambiarEstado = useCambiarEstado()
  const [ajustes, setAjustes] = useState(false)

  const abiertas = (eventos ?? []).filter((e) => e.estado !== 'completada')
  const habitosConEnfoque = (habitos ?? []).filter((h) => h.minutos_enfoque_meta != null)
  const valorVinculo = estado.vinculo.eventoId ? `e:${estado.vinculo.eventoId}` : estado.vinculo.habitoId ? `h:${estado.vinculo.habitoId}` : ''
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
              p.vincular({ eventoId: v.startsWith('e:') ? v.slice(2) : null, habitoId: v.startsWith('h:') ? v.slice(2) : null })
            }}
            ayuda="El tiempo se suma a la tarea o al hábito y a tu constancia del día."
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
                  p.vincular({ eventoId: null, habitoId: null })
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
                return (
                  <li key={s.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{tarea?.titulo ?? habito?.nombre ?? 'Enfoque libre'}</span>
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
