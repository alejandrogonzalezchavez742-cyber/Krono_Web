import { describe, expect, it } from 'vitest'
import { calcularRacha } from './racha'

const todos = [0, 1, 2, 3, 4, 5, 6]

describe('calcularRacha', () => {
  it('cuenta días seguidos y no castiga que hoy aún no se cumpla', () => {
    const c = new Set(['2026-12-06', '2026-12-07', '2026-12-08'])
    expect(calcularRacha(todos, c, '2026-12-09', '2026-12-01')).toEqual({ actual: 3, mejor: 3 })
  })

  it('un día programado sin cumplir rompe la racha', () => {
    const c = new Set(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08'])
    expect(calcularRacha(todos, c, '2026-12-08', '2026-12-01')).toEqual({ actual: 2, mejor: 3 })
  })

  it('salta los días no programados', () => {
    // Lunes, miércoles y viernes: 2026-12-02 (mié), 12-04 (vie), 12-07 (lun)
    const c = new Set(['2026-12-02', '2026-12-04', '2026-12-07'])
    expect(calcularRacha([1, 3, 5], c, '2026-12-08', '2026-12-01')).toEqual({ actual: 3, mejor: 3 })
  })
})
