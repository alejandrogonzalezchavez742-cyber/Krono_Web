import { cn } from '@/lib/cn'
import { CATEGORIAS, type Categoria } from './categorias'

/** La marca de Krono: un punto de color y, junto a él, el ícono de la categoría. */
export function MarcaCategoria({
  categoria,
  conIcono = true,
  sinTitulo = false,
  className,
}: {
  categoria: Categoria
  conIcono?: boolean
  /** Sin el globo nativo del navegador, cuando ya hay un Globo con más detalle */
  sinTitulo?: boolean
  className?: string
}) {
  const c = CATEGORIAS[categoria]
  const Icono = c.icono
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1', className)} title={sinTitulo ? undefined : c.nombre}>
      <span className={cn('size-2 rounded-full', c.punto)} aria-hidden />
      {conIcono && <Icono className={cn('size-3.5', c.texto)} aria-hidden />}
      <span className="sr-only">{c.nombre}</span>
    </span>
  )
}
