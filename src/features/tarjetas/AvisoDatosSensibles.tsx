import { ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/cn'
import { MENSAJE_DATOS_SENSIBLES } from './datosSensibles'

/** Recordatorio visible de que Krono no debe guardar datos de la tarjeta. */
export function AvisoDatosSensibles({ className, titulo = 'Protege tu información' }: { className?: string; titulo?: string }) {
  return (
    <div role="note" className={cn('flex items-start gap-2.5 rounded-xl bg-corte-tinte px-3 py-2.5 text-sm text-corte-texto', className)}>
      <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        <strong className="font-semibold">{titulo}.</strong> {MENSAJE_DATOS_SENSIBLES}
      </p>
    </div>
  )
}
