import { describe, expect, it } from 'vitest'
import { cargosDe, corteEn, desplazarPeriodo, gastosDelPeriodo, pagoDeCorte, periodoQueContiene, totalDe } from './periodos'

const gracia = { dia_corte: 10, dias_gracia: 20, dia_limite_pago: null }
const fijo = { dia_corte: 15, dias_gracia: null, dia_limite_pago: 5 }
const fin = { dia_corte: 31, dias_gracia: 20, dia_limite_pago: null }

describe('periodos de tarjeta', () => {
  it('ajusta el corte al último día en meses cortos', () => {
    expect(corteEn(fin, 2026, 1)).toBe('2026-02-28')
    expect(corteEn(fin, 2028, 1)).toBe('2028-02-29')
    expect(corteEn(fin, 2026, 3)).toBe('2026-04-30')
  })

  it('calcula el pago con días de gracia', () => {
    expect(pagoDeCorte(gracia, '2026-12-10')).toBe('2026-12-30')
  })

  it('un día fijo menor al corte cae en el mes siguiente', () => {
    expect(pagoDeCorte(fijo, '2026-12-15')).toBe('2027-01-05')
  })

  it('el gasto del día de corte entra en ese periodo; el del día siguiente, en el próximo', () => {
    expect(periodoQueContiene(gracia, '2026-12-10')).toEqual({ inicio: '2026-11-11', corte: '2026-12-10', pago: '2026-12-30' })
    expect(periodoQueContiene(gracia, '2026-12-11').corte).toBe('2027-01-10')
  })

  it('se desplaza entre periodos cruzando el año', () => {
    const p = periodoQueContiene(gracia, '2026-12-05')
    expect(desplazarPeriodo(gracia, p, 1).corte).toBe('2027-01-10')
    expect(desplazarPeriodo(gracia, p, -12).corte).toBe('2025-12-10')
  })

  it('suma devoluciones sin errores de redondeo', () => {
    expect(totalDe([{ monto: 0.1 }, { monto: 0.2 }, { monto: -0.3 }, { monto: 100.15 }])).toBe(100.15)
  })
})

describe('personas a las que les debo', () => {
  const aldo = { tipo: 'persona' as const, dia_corte: 13, dias_gracia: null, dia_limite_pago: null }

  it('el pago cae el mismo día y cubre lo comprado desde el pago anterior', () => {
    expect(periodoQueContiene(aldo, '2026-12-11')).toEqual({ inicio: '2026-11-14', corte: '2026-12-13', pago: '2026-12-13' })
    expect(periodoQueContiene(aldo, '2026-12-14').pago).toBe('2027-01-13')
  })
})

describe('compras a meses', () => {
  const g = { tarjeta_id: 't', fecha: '2026-01-31', monto: 1000, meses: 3, monto_total: null }

  it('reparte el precio en mensualidades; los centavos sobrantes van primero', () => {
    const cargos = cargosDe(g)
    expect(cargos.map((c) => c.monto)).toEqual([333.34, 333.33, 333.33])
    expect(totalDe(cargos)).toBe(1000)
    expect(cargos.map((c) => c.cuota)).toEqual([1, 2, 3])
  })

  it('cada mensualidad cae un mes después; el 31 se ajusta en meses cortos', () => {
    expect(cargosDe(g).map((c) => c.fecha)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
  })

  it('con intereses reparte el total con intereses', () => {
    expect(cargosDe({ ...g, monto_total: 1200 }).map((c) => c.monto)).toEqual([400, 400, 400])
  })

  it('de contado es un solo cargo, aunque no traiga meses', () => {
    expect(cargosDe({ tarjeta_id: 't', fecha: '2026-01-05', monto: -50 })).toEqual([
      { tarjeta_id: 't', fecha: '2026-01-05', monto: -50, fecha_compra: '2026-01-05', cuota: 1, meses: 1 },
    ])
  })

  it('el periodo suma solo la mensualidad que le toca, aunque la compra sea anterior', () => {
    const compra = { tarjeta_id: 't', fecha: '2026-11-20', monto: 1200, meses: 12, monto_total: null }
    const contado = { tarjeta_id: 't', fecha: '2026-12-01', monto: 300 }
    const p = periodoQueContiene(gracia, '2026-12-10') // 11 nov – 10 dic
    expect(totalDe(gastosDelPeriodo([compra, contado], 't', p))).toBe(400)
    const siguiente = desplazarPeriodo(gracia, p, 1) // 11 dic – 10 ene
    expect(gastosDelPeriodo([compra, contado], 't', siguiente).map((c) => [c.cuota, c.monto])).toEqual([[2, 100]])
  })
})
