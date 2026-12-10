import { describe, expect, it } from 'vitest'
import { detectarDatosSensibles } from './datosSensibles'

describe('detectarDatosSensibles', () => {
  it.each(['BBVA Azul', 'Visa terminación 1234', 'Tarjeta Oro', 'Amex 2', 'Pagar antes del día 5', null, ''])('acepta "%s"', (t) => {
    expect(detectarDatosSensibles(t)).toBeNull()
  })

  it.each([
    '4111111111111111',
    '4111 1111 1111 1111',
    '4111-1111-1111-1111',
    'Visa 12345',
    'vence 08/27',
    'vence 08-2027',
    'CVV 123',
    'mi nip es',
    'PIN del cajero',
    'contraseña: hola',
  ])('rechaza "%s"', (t) => {
    expect(detectarDatosSensibles(t)).not.toBeNull()
  })
})
