import { describe, expect, it } from 'vitest'
import type { Cumpleanos, Evento, Tarjeta } from '@/types/database'
import { construirOcurrencias, cumpleanosEn, edadEn } from './ocurrencias'

const base = { user_id: 'u', creado_en: '', actualizado_en: '' }

const evento = (o: Partial<Evento>): Evento => ({
  ...base, id: crypto.randomUUID(), tipo: 'tarea', titulo: 'x', notas: null, fecha: '2026-12-09', hora: null, contexto: null,
  prioridad: 'media', estado: 'por_hacer', completada_en: null, pomodoros_estimados: null, alarma_activa: false, alarma_notificada_en: null, ...o,
})

const tarjeta: Tarjeta = {
  ...base, id: 't1', nombre: 'Azul', dia_corte: 10, dias_gracia: 20, dia_limite_pago: null, activa: true,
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
          { ...base, id: 'g1', tarjeta_id: 't1', concepto: 'a', monto: 500, fecha: '2026-11-20', notas: null },
          { ...base, id: 'g2', tarjeta_id: 't1', concepto: 'b', monto: -100, fecha: '2026-12-10', notas: null },
          { ...base, id: 'g3', tarjeta_id: 't1', concepto: 'c', monto: 999, fecha: '2026-12-11', notas: null },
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
