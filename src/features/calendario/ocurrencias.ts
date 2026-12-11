/**
 * Arma lo que se ve en el calendario: junta en un solo mapa por día los
 * eventos (una fila cada uno), los cumpleaños (regla anual), los cortes y
 * pagos de tarjeta (regla mensual) y lo que otras personas me compartieron.
 * Es lógica pura: no toca la red.
 */
import { anioMes, dentro, deISO, normalizarMes } from '@/lib/fechas'
import { formatoDiaMes } from '@/lib/formato'
import type { Cumpleanos, Evento, FechaISO, Gasto, HoraISO, Recibido, Tarjeta } from '@/types/database'
import { corteEn, esPersona, gastosDelPeriodo, pagoDeCorte, periodoDeCorte, totalDe, type ReglaTarjeta } from '@/features/tarjetas/periodos'
import { ORDEN_CATEGORIAS, type Categoria } from './categorias'

/** Los días de gracia llegan a 60: un pago visible puede venir de un corte de 2-3 meses antes. */
export const MESES_ATRAS_PARA_PAGOS = 3

export type Origen =
  | { tipo: 'evento'; evento: Evento }
  | { tipo: 'cumpleanos'; cumpleanos: Cumpleanos }
  | { tipo: 'tarjeta'; tarjeta: Tarjeta }
  /** Algo que otra persona me compartió y acepté */
  | { tipo: 'compartido'; recibido: Recibido; tareaId?: string }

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
  /** Quién me lo compartió, si no es mío */
  de: string | null
  origen: Origen
}

export const ETIQUETA_CONTEXTO = { trabajo: 'Trabajo', casa: 'Casa', amigos: 'Amigos' } as const

type ReglaCumpleanos = Pick<Cumpleanos, 'fecha_nacimiento' | 'anio_conocido'>

/** Fecha del cumpleaños en un año; el 29 de febrero cae el 28 en años no bisiestos. */
export function cumpleanosEn(c: ReglaCumpleanos, anio: number): FechaISO | null {
  const [a, m, d] = c.fecha_nacimiento.split('-').map(Number)
  if (c.anio_conocido && anio < a!) return null
  const fecha = new Date(anio, m! - 1, d!)
  const valido = fecha.getMonth() === m! - 1
  return `${anio}-${String(m).padStart(2, '0')}-${String(valido ? d : 28).padStart(2, '0')}`
}

export function edadEn(c: ReglaCumpleanos, anio: number): number | null {
  return c.anio_conocido ? anio - deISO(c.fecha_nacimiento).getFullYear() : null
}

export function categoriaDeEvento(e: Pick<Evento, 'tipo' | 'prioridad'>): Categoria {
  if (e.tipo === 'junta') return 'junta'
  return e.prioridad === 'alta' ? 'prioritaria' : 'tarea'
}

type CamposEvento = Pick<Evento, 'titulo' | 'tipo' | 'hora' | 'contexto' | 'prioridad' | 'estado'> & { notas?: string | null }

function ocurrenciaDeEvento(e: CamposEvento, fecha: FechaISO, clave: string, origen: Origen, de: string | null): Ocurrencia {
  return {
    clave,
    fecha,
    categoria: categoriaDeEvento(e),
    titulo: e.titulo,
    detalle: e.notas ?? null,
    hora: e.hora,
    prioritaria: e.prioridad === 'alta',
    completada: e.estado === 'completada',
    etiqueta: e.contexto ? ETIQUETA_CONTEXTO[e.contexto] : null,
    monto: null,
    de,
    origen,
  }
}

export function deEvento(e: Evento, fecha: FechaISO): Ocurrencia {
  return ocurrenciaDeEvento(e, fecha, `e:${e.id}`, { tipo: 'evento', evento: e }, null)
}

function ocurrenciasDeCumpleanos(
  c: ReglaCumpleanos & { nombre: string; notas?: string | null },
  desde: FechaISO,
  hasta: FechaISO,
  prefijo: string,
  origen: Origen,
  de: string | null,
): Ocurrencia[] {
  const lista: Ocurrencia[] = []
  for (let anio = anioMes(desde).anio; anio <= anioMes(hasta).anio; anio++) {
    const dia = cumpleanosEn(c, anio)
    if (!dia || !dentro(dia, desde, hasta)) continue
    const edad = edadEn(c, anio)
    lista.push({
      clave: `${prefijo}:${anio}`,
      fecha: dia,
      categoria: 'cumpleanos',
      titulo: `Cumpleaños de ${c.nombre}`,
      detalle: edad == null ? (c.notas ?? null) : edad === 0 ? 'Día de nacimiento' : `Cumple ${edad} ${edad === 1 ? 'año' : 'años'}`,
      hora: null,
      prioritaria: false,
      completada: false,
      etiqueta: null,
      monto: null,
      de,
      origen,
    })
  }
  return lista
}

function ocurrenciasDeTarjeta(
  t: ReglaTarjeta & { nombre: string },
  /** null = no mostrar montos */
  gastos: (Pick<Gasto, 'tarjeta_id' | 'fecha' | 'monto'> & Partial<Pick<Gasto, 'meses' | 'monto_total'>>)[] | null,
  tarjetaId: string,
  desde: FechaISO,
  hasta: FechaISO,
  prefijo: string,
  origen: Origen,
  de: string | null,
): Ocurrencia[] {
  const lista: Ocurrencia[] = []
  const inicio = anioMes(desde)
  const fin = anioMes(hasta)
  for (let i = -MESES_ATRAS_PARA_PAGOS; ; i++) {
    const { anio, mes } = normalizarMes(inicio.anio, inicio.mes + i)
    if (anio > fin.anio || (anio === fin.anio && mes > fin.mes)) break
    const corte = corteEn(t, anio, mes)
    const pago = pagoDeCorte(t, corte)
    // A una persona solo se le paga: no tiene corte aparte
    const verCorte = !esPersona(t) && dentro(corte, desde, hasta)
    const verPago = dentro(pago, desde, hasta)
    if (!verCorte && !verPago) continue
    const periodo = periodoDeCorte(t, corte)
    const monto = gastos ? totalDe(gastosDelPeriodo(gastos, tarjetaId, periodo)) : null
    const base = { hora: null, prioritaria: false, completada: false, etiqueta: null, monto, de, origen }
    if (verCorte) {
      lista.push({
        ...base,
        clave: `${prefijo}:corte:${corte}`,
        fecha: corte,
        categoria: 'corte',
        titulo: `Corte · ${t.nombre}`,
        detalle: `Periodo del ${formatoDiaMes(periodo.inicio)} al ${formatoDiaMes(corte)}`,
      })
    }
    if (verPago) {
      lista.push({
        ...base,
        clave: `${prefijo}:pago:${pago}`,
        fecha: pago,
        categoria: 'pago',
        ...(esPersona(t)
          ? { titulo: `Pagar a ${t.nombre}`, detalle: `Lo del ${formatoDiaMes(periodo.inicio)} al ${formatoDiaMes(corte)}` }
          : { titulo: `Fecha límite de pago · ${t.nombre}`, detalle: `Monto del corte del ${formatoDiaMes(corte)}` }),
      })
    }
  }
  return lista
}

interface Fuentes {
  eventos: Evento[]
  cumpleanos: Cumpleanos[]
  tarjetas: Tarjeta[]
  /** Gastos desde MESES_ATRAS_PARA_PAGOS meses antes de `desde` */
  gastos: Gasto[]
  /** Lo que me compartieron y acepté */
  compartidos?: Recibido[]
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

  for (const c of f.cumpleanos) {
    ocurrenciasDeCumpleanos(c, desde, hasta, `c:${c.id}`, { tipo: 'cumpleanos', cumpleanos: c }, null).forEach(agregar)
  }

  for (const t of f.tarjetas) {
    if (!t.activa) continue
    ocurrenciasDeTarjeta(t, f.gastos, t.id, desde, hasta, `t:${t.id}`, { tipo: 'tarjeta', tarjeta: t }, null).forEach(agregar)
  }

  const aceptados = (f.compartidos ?? []).filter((r) => r.estado === 'aceptado' && r.datos)
  // Una tarea que me mandaron sola y que también está en un tablero compartido
  // se muestra una vez: la suelta, que admite notas y enfoque
  const sueltas = new Set(aceptados.flatMap((r) => (r.tipo === 'evento' && r.datos?.id ? [r.datos.id] : [])))

  for (const r of aceptados) {
    if (!r.datos) continue
    const origen: Origen = { tipo: 'compartido', recibido: r }
    const de = r.propietario_nombre
    const prefijo = `r:${r.id}`
    switch (r.tipo) {
      case 'evento':
        if (r.datos.fecha && dentro(r.datos.fecha, desde, hasta)) agregar(ocurrenciaDeEvento(r.datos, r.datos.fecha, prefijo, origen, de))
        break
      case 'cumpleanos':
        ocurrenciasDeCumpleanos(r.datos, desde, hasta, prefijo, origen, de).forEach(agregar)
        break
      case 'tablero':
        for (const t of r.datos.tareas) {
          if (t.fecha && dentro(t.fecha, desde, hasta) && !sueltas.has(t.id)) {
            agregar(ocurrenciaDeEvento({ ...t, tipo: 'tarea' }, t.fecha, `${prefijo}:${t.id}`, { ...origen, tareaId: t.id }, de))
          }
        }
        break
      case 'tarjeta': {
        if (!r.datos.activa) break
        // Los montos llegan como totales por día, y solo si me los compartieron
        const gastos = r.incluir_monto ? (r.datos.gastos_por_dia ?? []).map((g) => ({ ...g, tarjeta_id: r.id })) : null
        ocurrenciasDeTarjeta(r.datos, gastos, r.id, desde, hasta, prefijo, origen, de).forEach(agregar)
        break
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
