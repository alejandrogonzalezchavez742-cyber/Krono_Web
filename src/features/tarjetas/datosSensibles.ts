/**
 * Krono solo necesita un alias de la tarjeta (por ejemplo "BBVA Azul" o
 * "Visa terminación 1234"), nunca sus datos completos. Esta revisión
 * detecta lo que parece un dato sensible antes de guardarlo.
 *
 * La misma regla de dígitos está en la base de datos
 * (chk_tarjetas_sin_datos_sensibles), así que no se puede saltar desde fuera.
 */

/** 5 o más dígitos seguidos, aunque estén separados por espacios, puntos o guiones. Permite los últimos 4. */
const NUMERO_LARGO = /\d(?:[\s.-]?\d){4,}/
/** Fecha de vencimiento: 08/27, 08-2027 */
const VENCIMIENTO = /\b(0[1-9]|1[0-2])\s?[/-]\s?(\d{2}|\d{4})\b/
/** Palabras que delatan códigos de seguridad o accesos */
const PALABRAS = /\b(cvv|cvc|cv2|nip|pin|contraseñas?|password|clave de acceso|token)\b/i

export const MENSAJE_DATOS_SENSIBLES =
  'No escribas el número completo de la tarjeta, el CVV, el NIP, la fecha de vencimiento ni contraseñas. ' +
  'Krono solo necesita un nombre para reconocerla, como "BBVA Azul" o "Visa terminación 1234".'

/** Devuelve el motivo si el texto parece contener datos sensibles, o null si está bien. */
export function detectarDatosSensibles(texto: string | null | undefined): string | null {
  if (!texto) return null
  if (NUMERO_LARGO.test(texto)) return 'Parece un número de tarjeta o de cuenta. Usa como máximo los últimos 4 dígitos.'
  if (VENCIMIENTO.test(texto)) return 'Parece una fecha de vencimiento. No la guardes.'
  if (PALABRAS.test(texto)) return 'Parece un código de seguridad o una contraseña (CVV, NIP, PIN…). No lo guardes.'
  return null
}
