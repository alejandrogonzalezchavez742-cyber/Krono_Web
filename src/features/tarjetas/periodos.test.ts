import { describe, expect, it } from 'vitest'
import { corteEn, desplazarPeriodo, pagoDeCorte, periodoQueContiene, totalDe } from './periodos'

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
