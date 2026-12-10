/**
 * Krono solo necesita un alias de la tarjeta (por ejemplo "BBVA Azul" o
 * "Visa terminación 1234"), nunca sus datos completos. Esta revisión
 * detecta lo que parece un dato sensible antes de guardarlo.
 *
 * La misma regla está en la base de datos (texto_con_datos_sensibles y
 * chk_tarjetas_sin_datos_sensibles), así que no se puede saltar desde fuera.
 */

/**
 * 10 o más dígitos casi seguidos (con hasta 3 signos entre ellos: espacios,
 * guiones, puntos, comas, diagonales…): números de tarjeta o de cuenta.
 * Montos ("1,500.00") y fechas ("2026-03-01") no llegan a 10 dígitos.
 */
const NUMERO_LARGO = /\d(?:[^\d\p{L}]{0,3}\d){9,}/u
/** Fecha de vencimiento (8/27, 08-2027), solo si el texto habla de vencimiento */
const PALABRA_VENCE = /(venc|expir|caduc|valid|\bexp\b)/i
const VENCIMIENTO = /(^|\D)(0?[1-9]|1[0-2]) ?[/-] ?(\d{4}|\d{2})(\D|$)/
/** Palabras que delatan códigos de seguridad o accesos */
const PALABRAS = /(^|[^\p{L}])(cvv|cvc|cv2|nip|pin|contraseñas?|password|clave de acceso|token)([^\p{L}]|$)/iu

export const MENSAJE_DATOS_SENSIBLES =
  'No escribas el número completo de la tarjeta, el CVV, el NIP, la fecha de vencimiento ni contraseñas. ' +
  'Krono solo necesita un nombre para reconocerla, como "BBVA Azul" o "Visa terminación 1234".'

/** Devuelve el motivo si el texto parece contener datos sensibles, o null si está bien. */
export function detectarDatosSensibles(texto: string | null | undefined): string | null {
  if (!texto) return null
  if (NUMERO_LARGO.test(texto)) return 'Parece un número de tarjeta o de cuenta. Usa como máximo los últimos 4 dígitos.'
  if (PALABRA_VENCE.test(texto) && VENCIMIENTO.test(texto)) return 'Parece una fecha de vencimiento. No la guardes.'
  if (PALABRAS.test(texto)) return 'Parece un código de seguridad o una contraseña (CVV, NIP, PIN…). No lo guardes.'
  return null
}
