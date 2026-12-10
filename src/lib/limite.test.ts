import { describe, expect, it } from 'vitest'
import { estadoLimite } from './limite'

const ahora = new Date(2026, 11, 9, 15, 0) // 9 dic 2026, 15:00

describe('estadoLimite', () => {
  it('cuenta hacia atrás en minutos, horas y días', () => {
    expect(estadoLimite('2026-12-09', '15:40:00', ahora)).toMatchObject({ texto: 'vence en 40 min', urgente: true, vencida: false })
    expect(estadoLimite('2026-12-09', '18:00:00', ahora)).toMatchObject({ texto: 'vence en 3 h', urgente: true })
    expect(estadoLimite('2026-12-14', '15:00:00', ahora)).toMatchObject({ texto: 'vence en 5 días', urgente: false })
  })

  it('marca lo vencido', () => {
    expect(estadoLimite('2026-12-09', '13:00:00', ahora)).toMatchObject({ texto: 'venció hace 2 h', vencida: true })
  })

  it('sin hora vence al final del día', () => {
    expect(estadoLimite('2026-12-09', null, ahora)).toMatchObject({ vencida: false, cuando: expect.stringContaining('9') })
  })
})
