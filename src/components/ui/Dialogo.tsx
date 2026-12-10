import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { BotonIcono } from './Boton'

interface DialogoProps {
  abierto: boolean
  onCerrar: () => void
  titulo: string
  children: ReactNode
  /** Botones del pie (Guardar, Cancelar…) */
  pie?: ReactNode
}

/**
 * Diálogo modal sobre <dialog> nativo: el navegador ya gestiona el foco,
 * la tecla Escape y el fondo inerte.
 */
export function Dialogo({ abierto, onCerrar, titulo, children, pie }: DialogoProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (abierto && !d.open) d.showModal()
    if (!abierto && d.open) d.close()
  }, [abierto])

  return (
    <dialog
      ref={ref}
      // React propaga "close" por el árbol de componentes: solo cuenta el de este diálogo
      onClose={(e) => e.target === e.currentTarget && onCerrar()}
      onClick={(e) => e.target === ref.current && onCerrar()}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-borde bg-fondo p-0 text-texto shadow-tarjeta backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
    >
      {abierto && (
        <div className="flex max-h-[85dvh] flex-col">
          <header className="flex items-center justify-between gap-3 border-b border-borde px-5 py-3">
            <h2 className="font-display text-base font-semibold">{titulo}</h2>
            <BotonIcono etiqueta="Cerrar" onClick={onCerrar}>
              <X className="size-4" />
            </BotonIcono>
          </header>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {pie && <footer className="flex justify-end gap-2 border-t border-borde px-5 py-3">{pie}</footer>}
        </div>
      )}
    </dialog>
  )
}
