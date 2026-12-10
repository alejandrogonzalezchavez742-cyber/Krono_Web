import { useEffect, useRef, useState } from 'react'
import { hoyISO, sumarDias } from '@/lib/fechas'
import { formatoHora } from '@/lib/formato'
import { llaves, queryClient } from '@/lib/queryClient'
import { notificar } from '@/lib/notificaciones'
import { sonidos } from '@/lib/sonido'
import { useEventosRango, marcarAlarmaNotificada } from '@/features/eventos/api'
import { ETIQUETA_CONTEXTO } from '@/features/calendario/ocurrencias'

const INTERVALO_MS = 30_000

/**
 * Revisa cada 30 segundos las alarmas de juntas y tareas mientras Krono está
 * abierto. Al abrir, también avisa las pendientes de ayer. Cada aviso se marca
 * en la base de datos para que no se repita en otra pestaña ni al recargar.
 */
export function useAlarmas() {
  // En estado, para que a medianoche cambie el rango consultado aunque nadie navegue
  const [hoy, setHoy] = useState(hoyISO)
  useEffect(() => {
    const id = window.setInterval(() => setHoy(hoyISO()), INTERVALO_MS)
    return () => window.clearInterval(id)
  }, [])
  const { data: eventos } = useEventosRango(sumarDias(hoy, -1), hoy)
  const enCurso = useRef(new Set<string>())

  useEffect(() => {
    if (!eventos) return
    const revisar = async () => {
      const ahora = new Date()
      const hora = ahora.toTimeString().slice(0, 8)
      const dia = hoyISO()
      const pendientes = eventos.filter(
        (e) =>
          e.alarma_activa &&
          !e.alarma_notificada_en &&
          e.estado !== 'completada' &&
          e.fecha &&
          e.hora &&
          (e.fecha < dia || (e.fecha === dia && e.hora <= hora)) &&
          !enCurso.current.has(e.id),
      )
      if (!pendientes.length) return
      sonidos.alarma()
      for (const e of pendientes) {
        enCurso.current.add(e.id)
        const etiqueta = e.contexto ? `[${ETIQUETA_CONTEXTO[e.contexto]}] ` : ''
        notificar(`${etiqueta}${e.titulo}`, `${e.fecha === dia ? 'Hoy' : 'Ayer'} a las ${formatoHora(e.hora)}`, `krono-${e.id}`)
        try {
          await marcarAlarmaNotificada(e.id)
        } catch {
          enCurso.current.delete(e.id)
        }
      }
      void queryClient.invalidateQueries({ queryKey: llaves.eventos })
    }
    void revisar()
    const id = window.setInterval(() => void revisar(), INTERVALO_MS)
    return () => window.clearInterval(id)
  }, [eventos])
}
