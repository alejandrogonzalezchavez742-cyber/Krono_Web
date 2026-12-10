import { useId, type ComponentProps, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

const control =
  'w-full rounded-lg border border-borde bg-superficie px-3 text-sm text-texto placeholder:text-texto-3 ' +
  'transition-colors focus:border-acento focus:outline-none focus:ring-2 focus:ring-acento/25 disabled:opacity-60'

interface EnvolturaProps {
  etiqueta: string
  ayuda?: ReactNode
  error?: string | null
  className?: string
  children: (id: string) => ReactNode
}

function Envoltura({ etiqueta, ayuda, error, className, children }: EnvolturaProps) {
  const id = useId()
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-texto">
        {etiqueta}
      </label>
      {children(id)}
      {error ? (
        <p className="text-xs text-tarea-texto">{error}</p>
      ) : ayuda ? (
        <p className="text-xs text-texto-2">{ayuda}</p>
      ) : null}
    </div>
  )
}

type Comunes = { etiqueta: string; ayuda?: ReactNode; error?: string | null; envolturaClassName?: string }

export function CampoTexto({ etiqueta, ayuda, error, envolturaClassName, className, ...props }: Comunes & ComponentProps<'input'>) {
  return (
    <Envoltura etiqueta={etiqueta} ayuda={ayuda} error={error} className={envolturaClassName}>
      {(id) => <input id={id} className={cn(control, 'h-10', className)} aria-invalid={!!error} {...props} />}
    </Envoltura>
  )
}

export function CampoArea({ etiqueta, ayuda, error, envolturaClassName, className, ...props }: Comunes & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Envoltura etiqueta={etiqueta} ayuda={ayuda} error={error} className={envolturaClassName}>
      {(id) => <textarea id={id} rows={3} className={cn(control, 'resize-y py-2', className)} {...props} />}
    </Envoltura>
  )
}

export function CampoSelector({ etiqueta, ayuda, error, envolturaClassName, className, children, ...props }: Comunes & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Envoltura etiqueta={etiqueta} ayuda={ayuda} error={error} className={envolturaClassName}>
      {(id) => (
        <select id={id} className={cn(control, 'h-10', className)} {...props}>
          {children}
        </select>
      )}
    </Envoltura>
  )
}

export function Casilla({ etiqueta, className, ...props }: { etiqueta: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm text-texto', className)}>
      <input type="checkbox" className="size-4 rounded accent-acento" {...props} />
      {etiqueta}
    </label>
  )
}
