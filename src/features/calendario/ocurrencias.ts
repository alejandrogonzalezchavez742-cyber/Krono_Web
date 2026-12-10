/**
 * Arma lo que se ve en el calendario: junta en un solo mapa por día los
 * eventos (una fila cada uno), los cumpleaños (regla anual) y los cortes y
 * pagos de tarjeta (regla mensual). Es lógica pura: no toca la red.
 */
import { anioMes, dentro, deISO, normalizarMes } from '@/lib/fechas'
import type { Cumpleanos, Evento, FechaISO, Gasto, HoraISO, Tarjeta } from '@/types/database'
import { corteEn, gastosDelPeriodo, pagoDeCorte, periodoDeCorte, totalDe } from '@/features/tarjetas/periodos'
import { formatoDiaMes } from '@/lib/formato'
import { ORDEN_CATEGORIAS, type Categoria } from './categorias'

/** Los días de gracia llegan a 60: un pago visible puede venir de un corte de 2-3 meses antes. */
export const MESES_ATRAS_PARA_PAGOS = 3

export type Origen =
  | { tipo: 'evento'; evento: Evento }
  | { tipo: 'cumpleanos'; cumpleanos: Cumpleanos }
  | { tipo: 'tarjeta'; tarjeta: Tarjeta }

export interface Ocurrencia {
  clave: string
  fecha: FechaISO
  categoria: Categoria
  titulo: string
  detalle: string | null
  hora: HoraISO | null
  prioritaria: boolean
  completada: boolean
  /** Contexto de la junta (Trabajo, Casa, Amigos) */
  etiqueta: string | null
  /** Total del periodo, en cortes y pagos */
  monto: number | null
  origen: Origen
}

export const ETIQUETA_CONTEXTO = { trabajo: 'Trabajo', casa: 'Casa', amigos: 'Amigos' } as const

/** Fecha del cumpleaños en un año; el 29 de febrero cae el 28 en años no bisiestos. */
export function cumpleanosEn(c: Pick<Cumpleanos, 'fecha_nacimiento' | 'anio_conocido'>, anio: number): FechaISO | null {
  const [a, m, d] = c.fecha_nacimiento.split('-').map(Number)
  if (c.anio_conocido && anio < a!) return null
  const fecha = new Date(anio, m! - 1, d!)
  const valido = fecha.getMonth() === m! - 1
  return `${anio}-${String(m).padStart(2, '0')}-${String(valido ? d : 28).padStart(2, '0')}`
}

export function edadEn(c: Pick<Cumpleanos, 'fecha_nacimiento' | 'anio_conocido'>, anio: number): number | null {
  return c.anio_conocido ? anio - deISO(c.fecha_nacimiento).getFullYear() : null
}

export function categoriaDeEvento(e: Pick<Evento, 'tipo' | 'prioridad'>): Categoria {
  if (e.tipo === 'junta') return 'junta'
  return e.prioridad === 'alta' ? 'prioritaria' : 'tarea'
}

export function deEvento(e: Evento, fecha: FechaISO): Ocurrencia {
  return {
    clave: `e:${e.id}`,
    fecha,
    categoria: categoriaDeEvento(e),
    titulo: e.titulo,
    detalle: e.notas,
    hora: e.hora,
    prioritaria: e.prioridad === 'alta',
    completada: e.estado === 'completada',
    etiqueta: e.contexto ? ETIQUETA_CONTEXTO[e.contexto] : null,
    monto: null,
    origen: { tipo: 'evento', evento: e },
  }
}

interface Fuentes {
  eventos: Evento[]
  cumpleanos: Cumpleanos[]
  tarjetas: Tarjeta[]
  /** Gastos desde MESES_ATRAS_PARA_PAGOS meses antes de `desde` */
  gastos: Gasto[]
}

export function construirOcurrencias(f: Fuentes, desde: FechaISO, hasta: FechaISO): Map<FechaISO, Ocurrencia[]> {
  const mapa = new Map<FechaISO, Ocurrencia[]>()
  const agregar = (o: Ocurrencia) => {
    const lista = mapa.get(o.fecha)
    if (lista) lista.push(o)
    else mapa.set(o.fecha, [o])
  }

  for (const e of f.eventos) {
    if (e.fecha && dentro(e.fecha, desde, hasta)) agregar(deEvento(e, e.fecha))
  }

  const anioDesde = anioMes(desde).anio
  const anioHasta = anioMes(hasta).anio
  for (const c of f.cumpleanos) {
    for (let anio = anioDesde; anio <= anioHasta; anio++) {
      const dia = cumpleanosEn(c, anio)
      if (!dia || !dentro(dia, desde, hasta)) continue
      const edad = edadEn(c, anio)
      agregar({
        clave: `c:${c.id}:${anio}`,
        fecha: dia,
        categoria: 'cumpleanos',
        titulo: `Cumpleaños de ${c.nombre}`,
        detalle: edad == null ? c.notas : edad === 0 ? 'Día de nacimiento' : `Cumple ${edad} ${edad === 1 ? 'año' : 'años'}`,
        hora: null,
        prioritaria: false,
        completada: false,
        etiqueta: null,
        monto: null,
        origen: { tipo: 'cumpleanos', cumpleanos: c },
      })
    }
  }

  const inicio = anioMes(desde)
  const fin = anioMes(hasta)
  for (const t of f.tarjetas) {
    if (!t.activa) continue
    for (let i = -MESES_ATRAS_PARA_PAGOS; ; i++) {
      const { anio, mes } = normalizarMes(inicio.anio, inicio.mes + i)
      if (anio > fin.anio || (anio === fin.anio && mes > fin.mes)) break
      const corte = corteEn(t, anio, mes)
      const pago = pagoDeCorte(t, corte)
      const verCorte = dentro(corte, desde, hasta)
      const verPago = dentro(pago, desde, hasta)
      if (!verCorte && !verPago) continue
      const periodo = periodoDeCorte(t, corte)
      const total = totalDe(gastosDelPeriodo(f.gastos, t.id, periodo))
      const base = { hora: null, prioritaria: false, completada: false, etiqueta: null, monto: total, origen: { tipo: 'tarjeta', tarjeta: t } } as const
      if (verCorte) {
        agregar({
          ...base,
          clave: `t:${t.id}:corte:${corte}`,
          fecha: corte,
          categoria: 'corte',
          titulo: `Corte · ${t.nombre}`,
          detalle: `Periodo del ${formatoDiaMes(periodo.inicio)} al ${formatoDiaMes(corte)}`,
        })
      }
      if (verPago) {
        agregar({
          ...base,
          clave: `t:${t.id}:pago:${pago}`,
          fecha: pago,
          categoria: 'pago',
          titulo: `Fecha límite de pago · ${t.nombre}`,
          detalle: `Monto del corte del ${formatoDiaMes(corte)}`,
        })
      }
    }
  }

  for (const lista of mapa.values()) lista.sort(compararOcurrencias)
  return mapa
}

/** Prioritarias primero; luego pendientes antes que completadas; luego por hora, categoría y título. */
export function compararOcurrencias(a: Ocurrencia, b: Ocurrencia): number {
  return (
    Number(b.prioritaria) - Number(a.prioritaria) ||
    Number(a.completada) - Number(b.completada) ||
    (a.hora ?? '').localeCompare(b.hora ?? '') ||
    ORDEN_CATEGORIAS.indexOf(a.categoria) - ORDEN_CATEGORIAS.indexOf(b.categoria) ||
    a.titulo.localeCompare(b.titulo, 'es', { sensitivity: 'base' })
  )
}
