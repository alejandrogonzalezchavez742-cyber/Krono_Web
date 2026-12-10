/** Une clases condicionales: cn('a', falso && 'b', 'c') → 'a c'. */
export function cn(...clases: Array<string | false | null | undefined>): string {
  return clases.filter(Boolean).join(' ')
}
