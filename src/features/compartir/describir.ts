import { hoyISO } from '@/lib/fechas'
import { formatoDiaMes, formatoDiaMesLargo, formatoHora, formatoMoneda } from '@/lib/formato'
import type { Recibido } from '@/types/database'
import { cumpleanosEn, edadEn, ETIQUETA_CONTEXTO } from '@/features/calendario/ocurrencias'
import { esPersona, periodoQueContiene, totalDe, gastosDelPeriodo } from '@/features/tarjetas/periodos'

/** Título y detalle legibles de algo recibido, para tarjetas y avisos. */
export function describirRecibido(r: Recibido): { titulo: string; detalle: string } {
  const hoy = hoyISO()
  switch (r.tipo) {
    case 'cumpleanos': {
      if (!r.datos) return { titulo: 'Cumpleaños', detalle: 'Ya no está disponible' }
      const anio = Number(hoy.slice(0, 4))
      let dia = cumpleanosEn(r.datos, anio)
      if (dia && dia < hoy) dia = cumpleanosEn(r.datos, anio + 1)
      const edad = dia ? edadEn(r.datos, Number(dia.slice(0, 4))) : null
      return {
        titulo: `Cumpleaños de ${r.datos.nombre}`,
        detalle: dia ? `${formatoDiaMesLargo(dia)}${edad != null ? ` · cumple ${edad}` : ''}` : '',
      }
    }
    case 'tarjeta': {
      if (!r.datos) return { titulo: 'Tarjeta', detalle: 'Ya no está disponible' }
      const p = periodoQueContiene(r.datos, hoy)
      const gastos = (r.datos.gastos_por_dia ?? []).map((g) => ({ ...g, tarjeta_id: 't' }))
      const total = r.incluir_monto ? ` · ${formatoMoneda(totalDe(gastosDelPeriodo(gastos, 't', p)))}` : ''
      if (esPersona(r.datos)) return { titulo: `Pagar a ${r.datos.nombre}`, detalle: `Pago ${formatoDiaMes(p.pago)}${total}` }
      return { titulo: r.datos.nombre, detalle: `Corte ${formatoDiaMes(p.corte)} · pago ${formatoDiaMes(p.pago)}${total}` }
    }
    case 'evento': {
      if (!r.datos) return { titulo: 'Tarea', detalle: 'Ya no está disponible' }
      const d = r.datos
      const partes = [
        d.fecha ? formatoDiaMesLargo(d.fecha) + (d.hora ? `, ${formatoHora(d.hora)}` : '') : 'Sin fecha',
        d.contexto ? ETIQUETA_CONTEXTO[d.contexto] : null,
        d.estado === 'completada' ? 'Completada' : d.estado === 'en_progreso' ? 'En progreso' : null,
      ]
      return { titulo: `${d.prioridad === 'alta' ? '★ ' : ''}${d.titulo}`, detalle: partes.filter(Boolean).join(' · ') }
    }
    case 'tablero': {
      if (!r.datos) return { titulo: 'Tablero', detalle: 'Ya no está disponible' }
      const pendientes = r.datos.tareas.filter((t) => t.estado !== 'completada').length
      return {
        titulo: `Tablero ${r.datos.nombre}`,
        detalle: r.datos.terminado
          ? 'Proyecto terminado'
          : `${r.datos.tareas.length} tareas · ${pendientes} pendientes`,
      }
    }
  }
}
