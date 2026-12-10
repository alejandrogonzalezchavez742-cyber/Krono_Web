/**
 * Correos con los que se entró con éxito en este navegador, del más reciente
 * al más antiguo. Solo se guardan correos: nunca contraseñas ni tokens.
 */
const LLAVE = 'krono-correos-recientes'
const MAXIMO = 5

export function leerCorreosRecientes(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(LLAVE) ?? '[]')
    return Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string').slice(0, MAXIMO) : []
  } catch {
    return []
  }
}

function escribir(lista: string[]): string[] {
  try {
    localStorage.setItem(LLAVE, JSON.stringify(lista))
  } catch {
    // Sin almacenamiento simplemente no se recuerdan
  }
  return lista
}

export function recordarCorreo(correo: string): string[] {
  const c = correo.trim().toLowerCase()
  return escribir([c, ...leerCorreosRecientes().filter((x) => x !== c)].slice(0, MAXIMO))
}

export function olvidarCorreo(correo: string): string[] {
  return escribir(leerCorreosRecientes().filter((x) => x !== correo))
}
