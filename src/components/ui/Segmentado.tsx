import { cn } from '@/lib/cn'

interface Opcion<T extends string> {
  valor: T
  etiqueta: string
}

/** Grupo de botones excluyentes (filtros, modos del temporizador…). */
export function Segmentado<T extends string>({
  opciones,
  valor,
  onCambio,
  etiqueta,
  className,
}: {
  opciones: Opcion<T>[]
  valor: T
  onCambio: (v: T) => void
  etiqueta: string
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className={cn('inline-flex flex-wrap gap-1 rounded-xl bg-hover p-1', className)}>
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={o.valor === valor}
          onClick={() => onCambio(o.valor)}
          className={cn(
            'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
            o.valor === valor ? 'bg-superficie text-texto shadow-sm' : 'text-texto-2 hover:text-texto',
          )}
        >
          {o.etiqueta}
        </button>
      ))}
    </div>
  )
}
