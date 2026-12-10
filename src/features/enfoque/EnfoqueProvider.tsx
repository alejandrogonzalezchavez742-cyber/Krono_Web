import { createContext, use, useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { formatoReloj } from '@/lib/formato'
import { notificar } from '@/lib/notificaciones'
import { sonidos } from '@/lib/sonido'
import type { TipoSesion } from '@/types/database'
import { useCambiarEstado, useEventosTablero } from '@/features/eventos/api'
import { PERFIL_POR_DEFECTO, usePerfil } from '@/features/perfil/api'
import { useRegistrarSesion } from './api'
import {
  estadoInicial,
  reducirPomodoro,
  restantesAhora,
  SIN_VINCULO,
  transcurridos,
  type Duraciones,
  type EstadoPomodoro,
  type Vinculo,
} from './pomodoro'

export const NOMBRE_MODO: Record<TipoSesion, string> = {
  enfoque: 'Enfoque',
  descanso_corto: 'Descanso corto',
  descanso_largo: 'Descanso largo',
}

/** Una sesión terminada antes de este mínimo no se guarda (no cuenta como enfoque). */
const MINIMO_SEGUNDOS_GUARDAR = 60

interface ContextoEnfoque {
  estado: EstadoPomodoro
  restantes: number
  duraciones: Duraciones
  cambiarModo: (m: TipoSesion) => void
  iniciar: () => void
  pausar: () => void
  reiniciar: () => void
  /** Termina ya: guarda lo enfocado (si pasa del mínimo) y pasa al siguiente modo */
  terminar: () => void
  vincular: (v: Vinculo) => void
  /** Duración libre para esta sesión (solo antes de empezar) */
  fijarDuracion: (minutos: number) => void
  /** Prepara un enfoque vinculado a una tarea, desde cualquier pantalla */
  enfocarEnEvento: (eventoId: string) => void
  /** Igual, para una tarea que otra persona me compartió */
  /** Tarea compartida suelta, o una tarjeta (tareaId) de un tablero compartido */
  enfocarEnCompartido: (compartidoId: string, tareaId?: string) => void
  /** Resultado de guardar la última sesión, si hay algo que contar */
  avisoGuardado: { tipo: 'error' | 'info'; texto: string } | null
  descartarAvisoGuardado: () => void
  /** Evento cuyo Pomodoro acaba de completarse: se pregunta si ya quedó listo */
  eventoPorConfirmar: string | null
  descartarConfirmacion: () => void
}

const Contexto = createContext<ContextoEnfoque | null>(null)

export function EnfoqueProvider({ children }: { children: ReactNode }) {
  const { data: perfil } = usePerfil()
  const p = perfil ?? PERFIL_POR_DEFECTO
  const duraciones = useMemo<Duraciones>(
    () => ({
      enfoque: p.minutos_enfoque,
      descanso_corto: p.minutos_descanso_corto,
      descanso_largo: p.minutos_descanso_largo,
      ciclo: p.sesiones_por_ciclo,
    }),
    [p.minutos_enfoque, p.minutos_descanso_corto, p.minutos_descanso_largo, p.sesiones_por_ciclo],
  )

  const [estado, despachar] = useReducer(reducirPomodoro, duraciones, estadoInicial)
  const [ahora, setAhora] = useState(() => Date.now())
  const [eventoPorConfirmar, setEventoPorConfirmar] = useState<string | null>(null)
  const [avisoGuardado, setAvisoGuardado] = useState<ContextoEnfoque['avisoGuardado']>(null)
  const registrar = useRegistrarSesion()
  const cambiarEstado = useCambiarEstado()
  const { data: eventos } = useEventosTablero()

  // Si cambian las duraciones del perfil y la sesión no ha empezado, se aplican
  useEffect(() => {
    if (estado.inicioEn == null) despachar({ tipo: 'modo', modo: estado.modo, duraciones })
    // Solo debe reaccionar a las duraciones, no a cada tick del estado
  }, [duraciones])

  // Reloj: solo late mientras corre
  useEffect(() => {
    if (!estado.corriendo) return
    const id = window.setInterval(() => {
      const t = Date.now()
      setAhora(t)
      despachar({ tipo: 'tick', ahora: t })
    }, 250)
    return () => window.clearInterval(id)
  }, [estado.corriendo])

  const guardar = useCallback(
    (e: EstadoPomodoro, completada: boolean, fin: number) => {
      const segundos = completada ? e.planeados : transcurridos(e, fin)
      if (e.inicioEn == null || segundos < MINIMO_SEGUNDOS_GUARDAR) return
      const esEnfoque = e.modo === 'enfoque'
      registrar.mutate({
        tipo: e.modo,
        evento_id: esEnfoque ? e.vinculo.eventoId : null,
        habito_id: esEnfoque ? e.vinculo.habitoId : null,
        compartido_id: esEnfoque ? e.vinculo.compartidoId : null,
        tarea_compartida_id: esEnfoque ? e.vinculo.tareaCompartidaId : null,
        inicio: new Date(e.inicioEn).toISOString(),
        fin: new Date(fin).toISOString(),
        segundos_planeados: e.planeados,
        segundos_reales: segundos,
        completada,
      }, {
        onSuccess: ({ sinVinculo }) =>
          sinVinculo &&
          setAvisoGuardado({ tipo: 'info', texto: 'La tarea ya no existe o dejó de estar compartida: tu tiempo se guardó como enfoque libre.' }),
        onError: (err) => setAvisoGuardado({ tipo: 'error', texto: `No se pudo guardar tu sesión de enfoque: ${err.message}` }),
      })
    },
    [registrar],
  )

  // Fin natural: el tick dejó el contador en cero
  const avisado = useRef<number | null>(null)
  useEffect(() => {
    if (estado.corriendo || estado.restantes > 0 || estado.inicioEn == null) return
    if (avisado.current === estado.inicioEn) return
    avisado.current = estado.inicioEn
    const fin = Date.now()
    guardar(estado, true, fin)
    sonidos.terminar()
    const fueEnfoque = estado.modo === 'enfoque'
    notificar(
      fueEnfoque ? '¡Enfoque completado!' : 'Se acabó el descanso',
      fueEnfoque ? 'Tómate un respiro.' : 'Vuelve a lo que importa.',
      'krono-enfoque',
    )
    if (fueEnfoque && estado.vinculo.eventoId) setEventoPorConfirmar(estado.vinculo.eventoId)
    despachar({ tipo: 'siguiente', duraciones, enfoqueCompletado: fueEnfoque })
  }, [estado, duraciones, guardar])

  const restantes = restantesAhora(estado, ahora)

  // El tiempo en la pestaña, para verlo desde otras ventanas
  useEffect(() => {
    document.title = estado.inicioEn != null ? `${formatoReloj(restantes)} · ${NOMBRE_MODO[estado.modo]} — Krono` : 'Krono'
  }, [restantes, estado.modo, estado.inicioEn])

  const iniciar = useCallback(() => {
    const t = Date.now()
    setAhora(t)
    sonidos.iniciar()
    despachar({ tipo: 'iniciar', ahora: t })
    // Enfocarse en una tarea la mueve a "En progreso" en el tablero
    const id = estado.vinculo.eventoId
    if (estado.modo === 'enfoque' && id && eventos?.find((e) => e.id === id)?.estado === 'por_hacer') {
      cambiarEstado.mutate({ id, estado: 'en_progreso' })
    }
  }, [estado.vinculo.eventoId, estado.modo, eventos, cambiarEstado])

  const valor = useMemo<ContextoEnfoque>(
    () => ({
      estado,
      restantes,
      duraciones,
      cambiarModo: (modo) => {
        if (estado.inicioEn != null) guardar(estado, false, Date.now())
        despachar({ tipo: 'modo', modo, duraciones })
      },
      iniciar,
      pausar: () => {
        sonidos.pausar()
        despachar({ tipo: 'pausar', ahora: Date.now() })
      },
      reiniciar: () => despachar({ tipo: 'reiniciar' }),
      terminar: () => {
        guardar(estado, false, Date.now())
        despachar({ tipo: 'siguiente', duraciones, enfoqueCompletado: false })
      },
      vincular: (v) => despachar({ tipo: 'vincular', vinculo: v }),
      fijarDuracion: (minutos) => despachar({ tipo: 'duracion', minutos }),
      enfocarEnEvento: (eventoId) => {
        if (estado.inicioEn == null && estado.modo !== 'enfoque') despachar({ tipo: 'modo', modo: 'enfoque', duraciones })
        despachar({ tipo: 'vincular', vinculo: { ...SIN_VINCULO, eventoId } })
      },
      enfocarEnCompartido: (compartidoId, tareaId) => {
        if (estado.inicioEn == null && estado.modo !== 'enfoque') despachar({ tipo: 'modo', modo: 'enfoque', duraciones })
        despachar({ tipo: 'vincular', vinculo: { ...SIN_VINCULO, compartidoId, tareaCompartidaId: tareaId ?? null } })
      },
      eventoPorConfirmar,
      descartarConfirmacion: () => setEventoPorConfirmar(null),
      avisoGuardado,
      descartarAvisoGuardado: () => setAvisoGuardado(null),
    }),
    [estado, restantes, duraciones, guardar, iniciar, eventoPorConfirmar, avisoGuardado],
  )

  return <Contexto value={valor}>{children}</Contexto>
}

export function useEnfoque(): ContextoEnfoque {
  const ctx = use(Contexto)
  if (!ctx) throw new Error('useEnfoque debe usarse dentro de <EnfoqueProvider>')
  return ctx
}
