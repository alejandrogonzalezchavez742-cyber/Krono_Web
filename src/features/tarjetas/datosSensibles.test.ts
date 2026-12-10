import { describe, expect, it } from 'vitest'
import { detectarDatosSensibles } from './datosSensibles'

describe('detectarDatosSensibles', () => {
  it.each(['BBVA Azul', 'Visa terminación 1234', 'Tarjeta Oro', 'Amex 2', 'Pagar antes del día 5', 'anualidad $1,500.00', 'corte 2026-03-01', 'pago entre 10-20', 'limite 50000', null, ''])('acepta "%s"', (t) => {
    expect(detectarDatosSensibles(t)).toBeNull()
  })

  it.each([
    '4111111111111111',
    '4111 1111 1111 1111',
    '4111-1111-1111-1111',
    '4111 - 1111 - 1111 - 1111',
    '4111/1111/1111/1111',
    '4111_1111_1111_1111',
    'cuenta 0123456789',
    'vence 08/27',
    'vence 8/27',
    'exp 08-2027',
    'CVV 123',
    'mi nip es',
    'PIN del cajero',
    'contraseña: hola',
  ])('rechaza "%s"', (t) => {
    expect(detectarDatosSensibles(t)).not.toBeNull()
  })
})
