import { describe, expect, it } from 'vitest'
import type { Cumpleanos, Evento, Tarjeta } from '@/types/database'
import { construirOcurrencias, cumpleanosEn, edadEn } from './ocurrencias'

const base = { user_id: 'u', creado_en: '', actualizado_en: '' }

const evento = (o: Partial<Evento>): Evento => ({
  ...base, id: crypto.randomUUID(), tipo: 'tarea', titulo: 'x', notas: null, fecha: '2026-12-09', hora: null, contexto: null,
  prioridad: 'media', estado: 'por_hacer', completada_en: null, tablero_id: 'b1', oculta: false, con_enfoque: false, alarma_activa: false, alarma_notificada_en: null, aviso_previo_en: null, ...o,
})

const tarjeta: Tarjeta = {
  ...base, id: 't1', nombre: 'Azul', tipo: 'tarjeta', dia_corte: 10, dias_gracia: 20, dia_limite_pago: null, activa: true,
  notas: null, ultimo_aviso_corte: null, ultimo_aviso_pago: null,
}

describe('cumpleaños', () => {
  const lucia = { fecha_nacimiento: '2000-02-29', anio_conocido: true }
  it('el 29 de febrero cae el 28 en años no bisiestos', () => {
    expect(cumpleanosEn(lucia, 2027)).toBe('2027-02-28')
    expect(cumpleanosEn(lucia, 2028)).toBe('2028-02-29')
  })
  it('no aparece antes de nacer, salvo que no se sepa el año', () => {
    expect(cumpleanosEn(lucia, 1999)).toBeNull()
    expect(cumpleanosEn({ ...lucia, anio_conocido: false }, 1999)).toBe('1999-02-28')
    expect(edadEn({ ...lucia, anio_conocido: false }, 2026)).toBeNull()
  })
})

describe('construirOcurrencias', () => {
  it('pone varias cosas el mismo día con las prioritarias primero', () => {
    const mapa = construirOcurrencias(
      {
        eventos: [
          evento({ titulo: 'B normal' }),
          evento({ titulo: 'A hecha', estado: 'completada' }),
          evento({ titulo: 'Z urgente', prioridad: 'alta' }),
          evento({ titulo: 'Sin fecha', fecha: null }),
        ],
        cumpleanos: [{ ...base, id: 'c', nombre: 'Ana', fecha_nacimiento: '1996-12-09', anio_conocido: true, contacto_id: null, notas: null, ultimo_aviso_anio: null } satisfies Cumpleanos],
        tarjetas: [],
        gastos: [],
      },
      '2026-12-01',
      '2026-12-31',
    )
    const dia = mapa.get('2026-12-09')!
    expect(dia.map((o) => o.titulo)).toEqual(['Z urgente', 'B normal', 'Cumpleaños de Ana', 'A hecha'])
    expect(dia[2]!.detalle).toBe('Cumple 30 años')
  })

  it('marca el corte con el total del periodo y el pago que viene de un corte anterior', () => {
    const mapa = construirOcurrencias(
      {
        eventos: [],
        cumpleanos: [],
        tarjetas: [tarjeta],
        gastos: [
          { ...base, id: 'g1', tarjeta_id: 't1', concepto: 'a', monto: 500, fecha: '2026-11-20', meses: 1, con_intereses: false, monto_total: null, notas: null },
          { ...base, id: 'g2', tarjeta_id: 't1', concepto: 'b', monto: -100, fecha: '2026-12-10', meses: 1, con_intereses: false, monto_total: null, notas: null },
          { ...base, id: 'g3', tarjeta_id: 't1', concepto: 'c', monto: 999, fecha: '2026-12-11', meses: 1, con_intereses: false, monto_total: null, notas: null },
        ],
      },
      '2026-12-01',
      '2026-12-31',
    )
    expect(mapa.get('2026-12-10')![0]).toMatchObject({ categoria: 'corte', monto: 400 })
    expect(mapa.get('2026-12-30')![0]).toMatchObject({ categoria: 'pago', monto: 400 })
    // El pago del corte de noviembre (10 nov + 20 días = 30 nov) queda fuera de diciembre
    expect([...mapa.values()].flat()).toHaveLength(2)
  })
})

describe('lo compartido en el calendario', () => {
  const base = { id: 'r1', estado: 'aceptado' as const, propietario_nombre: 'Ana', mensaje: null, creado_en: '' }
  const reglaTarjeta = { nombre: 'Oro', dia_corte: 10, dias_gracia: 20, dia_limite_pago: null, activa: true }
  const gastos = [{ fecha: '2026-12-01', monto: 300 }]

  it('muestra el cumpleaños y el evento compartidos con quién los mandó', () => {
    const mapa = construirOcurrencias(
      {
        eventos: [], cumpleanos: [], tarjetas: [], gastos: [],
        compartidos: [
          { ...base, incluir_monto: false, tipo: 'cumpleanos', datos: { nombre: 'Luis', fecha_nacimiento: '2000-12-20', anio_conocido: true } },
          { ...base, id: 'r2', incluir_monto: false, tipo: 'evento', datos: { id: 'e1', titulo: 'Mudanza', tipo: 'tarea', fecha: '2026-12-20', hora: null, contexto: null, prioridad: 'alta', estado: 'por_hacer' } },
        ],
      },
      '2026-12-01',
      '2026-12-31',
    )
    const dia = mapa.get('2026-12-20')!
    expect(dia.map((o) => [o.titulo, o.de])).toEqual([['Mudanza', 'Ana'], ['Cumpleaños de Luis', 'Ana']])
    expect(dia[0]!.prioritaria).toBe(true)
  })

  it('una tarjeta compartida sin montos no muestra el total aunque haya gastos', () => {
    const sin = construirOcurrencias(
      { eventos: [], cumpleanos: [], tarjetas: [], gastos: [], compartidos: [{ ...base, incluir_monto: false, tipo: 'tarjeta', datos: { ...reglaTarjeta, gastos_por_dia: gastos } }] },
      '2026-12-01',
      '2026-12-31',
    )
    expect(sin.get('2026-12-10')![0]).toMatchObject({ categoria: 'corte', monto: null, de: 'Ana' })

    const con = construirOcurrencias(
      { eventos: [], cumpleanos: [], tarjetas: [], gastos: [], compartidos: [{ ...base, incluir_monto: true, tipo: 'tarjeta', datos: { ...reglaTarjeta, gastos_por_dia: gastos } }] },
      '2026-12-01',
      '2026-12-31',
    )
    expect(con.get('2026-12-10')![0]!.monto).toBe(300)
  })

  it('una tarea compartida sola y también dentro de un tablero compartido sale una vez', () => {
    const tarea = { id: 'e1', titulo: 'Mudanza', fecha: '2026-12-20', hora: null, contexto: null, prioridad: 'media' as const, estado: 'por_hacer' as const, con_enfoque: false }
    const mapa = construirOcurrencias(
      {
        eventos: [], cumpleanos: [], tarjetas: [], gastos: [],
        compartidos: [
          { ...base, id: 'rt', incluir_monto: false, tipo: 'tablero', datos: { tablero_id: 't1', nombre: 'Casa', terminado: false, tareas: [tarea] } },
          { ...base, id: 're', incluir_monto: false, tipo: 'evento', datos: { ...tarea, tipo: 'tarea' } },
        ],
      },
      '2026-12-01',
      '2026-12-31',
    )
    expect(mapa.get('2026-12-20')!.map((o) => o.clave)).toEqual(['r:re'])
  })

  it('ignora lo pendiente y lo que ya no existe', () => {
    const mapa = construirOcurrencias(
      {
        eventos: [], cumpleanos: [], tarjetas: [], gastos: [],
        compartidos: [
          { ...base, estado: 'pendiente', incluir_monto: false, tipo: 'cumpleanos', datos: { nombre: 'X', fecha_nacimiento: '2000-12-20', anio_conocido: true } },
          { ...base, incluir_monto: false, tipo: 'evento', datos: null },
        ],
      },
      '2026-12-01',
      '2026-12-31',
    )
    expect(mapa.size).toBe(0)
  })
})

describe('personas a las que les debo en el calendario', () => {
  it('solo aparece el pago, con lo que le debo incluida la mensualidad', () => {
    const aldo: Tarjeta = { ...tarjeta, id: 'p1', nombre: 'Aldo', tipo: 'persona', dia_corte: 13, dias_gracia: null }
    const mapa = construirOcurrencias(
      {
        eventos: [],
        cumpleanos: [],
        tarjetas: [aldo],
        gastos: [
          { ...base, id: 'g1', tarjeta_id: 'p1', concepto: 'Kaiju', monto: 156, fecha: '2026-12-11', meses: 1, con_intereses: false, monto_total: null, notas: null },
          { ...base, id: 'g2', tarjeta_id: 'p1', concepto: 'Tenis', monto: 600, fecha: '2026-11-01', meses: 6, con_intereses: false, monto_total: null, notas: null },
        ],
        compartidos: [],
      },
      '2026-12-01',
      '2026-12-31',
    )
    const dia = mapa.get('2026-12-13') ?? []
    expect(dia.map((o) => [o.categoria, o.titulo, o.monto])).toEqual([['pago', 'Pagar a Aldo', 256]])
    expect([...mapa.values()].flat().some((o) => o.categoria === 'corte')).toBe(false)
  })
})
