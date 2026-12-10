import { useState, type FormEvent } from 'react'
import { Send, X } from 'lucide-react'
import { BotonIcono, MensajeError } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useAuth } from '@/features/auth/AuthProvider'
import { LIMITE_NOTA, useAgregarNota, useBorrarNota, useNotas } from './api'

const hora = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/**
 * Notas muy cortas sobre una tarea compartida. El destinatario las escribe;
 * el propietario las lee (y recibe un aviso por cada una).
 */
export function NotasCompartidas({
  compartidoId,
  eventoId,
  puedeEscribir,
}: {
  compartidoId: string
  /** En un tablero compartido, la tarjeta de la que son las notas */
  eventoId?: string
  puedeEscribir: boolean
}) {
  const { userId } = useAuth()
  const { data: todas } = useNotas(compartidoId)
  const notas = todas?.filter((n) => (eventoId ? n.evento_id === eventoId : !n.evento_id))
  const agregar = useAgregarNota()
  const borrar = useBorrarNota()
  const [texto, setTexto] = useState('')

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!texto.trim()) return
    agregar.mutate({ compartidoId, eventoId, texto }, { onSuccess: () => setTexto('') })
  }

  if (!puedeEscribir && !notas?.length) return <p className="text-xs text-texto-3">Sin notas todavía.</p>

  return (
    <div className="flex flex-col gap-2">
      {!!notas?.length && (
        <ul className="flex flex-col gap-1.5">
          {notas.map((n) => (
            <li key={n.id} className="group flex items-start gap-2 rounded-lg bg-superficie px-2.5 py-1.5 text-sm">
              <span className="min-w-0 flex-1 break-words">{n.texto}</span>
              <span className="shrink-0 text-[11px] text-texto-3">{hora.format(new Date(n.creado_en))}</span>
              {n.autor_id === userId && (
                <button
                  type="button"
                  aria-label="Borrar nota"
                  onClick={() => borrar.mutate({ id: n.id, compartidoId })}
                  className="text-texto-3 opacity-0 group-hover:opacity-100 hover:text-texto focus-visible:opacity-100"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {puedeEscribir && (
        <form onSubmit={enviar} className="flex items-center gap-1">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Nota corta</span>
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={LIMITE_NOTA}
              placeholder="Nota corta…"
              className="h-9 w-full rounded-lg border border-borde bg-superficie pr-14 pl-3 text-sm focus:border-acento focus:outline-none"
            />
            <span className={cn('absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] tabular', texto.length >= LIMITE_NOTA ? 'text-tarea-texto' : 'text-texto-3')}>
              {texto.length}/{LIMITE_NOTA}
            </span>
          </label>
          <BotonIcono etiqueta="Enviar nota" type="submit" disabled={!texto.trim() || agregar.isPending}>
            <Send className="size-4" />
          </BotonIcono>
        </form>
      )}
      {agregar.error && <MensajeError error={agregar.error} />}
    </div>
  )
}
