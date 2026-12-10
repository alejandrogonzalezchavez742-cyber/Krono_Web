import { useState, type FormEvent } from 'react'
import { Send, TriangleAlert, X } from 'lucide-react'
import { Boton, BotonIcono, CampoTexto, Casilla, Dialogo, Insignia, MensajeError } from '@/components/ui'
import type { TipoCompartido } from '@/types/database'
import { LIMITE_NOTA, useCompartir, useEnviados, useQuitarCompartido } from './api'
import { NOMBRE_ESTADO, TONO_ESTADO } from './estados'

interface Props {
  abierto: boolean
  onCerrar: () => void
  tipo: TipoCompartido
  recursoId: string
  /** Lo que se comparte, para el título: "Cumpleaños de Ana", "Banco Azul"… */
  nombre: string
}

const QUE: Record<TipoCompartido, string> = {
  cumpleanos: 'Se compartirá el nombre y la fecha. Tus notas no.',
  tarjeta: 'Se compartirán el nombre, el día de corte y la fecha límite de pago. Nunca el detalle de tus gastos ni tus notas.',
  evento: 'Se compartirán el título, la fecha, la hora y la prioridad. Tus notas no. La otra persona podrá dejar notas cortas y enfocarse en ella.',
  tablero:
    'Se compartirá el tablero completo: sus tareas con título, fecha límite, prioridad y estado. Lo verá siempre actualizado y podrá mover las tarjetas entre columnas, dejarles notas cortas y enfocarse en ellas; crear, editar y eliminar sigue siendo solo tuyo. Tus notas y las tarjetas ocultas no se comparten.',
}

export function CompartirDialogo(props: Props) {
  return props.abierto ? <Formulario key={props.recursoId} {...props} /> : null
}

function Formulario({ abierto, onCerrar, tipo, recursoId, nombre }: Props) {
  const [correo, setCorreo] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [incluirMonto, setIncluirMonto] = useState(false)
  const [advertencia, setAdvertencia] = useState(false)
  const [enviadoA, setEnviadoA] = useState<string | null>(null)
  const compartir = useCompartir()
  const quitar = useQuitarCompartido()
  const { data: enviados } = useEnviados()

  const yaCompartido = (enviados ?? []).filter((c) => c.tipo === tipo && c.recurso_id === recursoId)

  function enviar(e: FormEvent) {
    e.preventDefault()
    setEnviadoA(null)
    compartir.mutate(
      { correo: correo.trim(), tipo, recursoId, incluirMonto, mensaje },
      {
        onSuccess: () => {
          setEnviadoA(correo.trim())
          setCorreo('')
          setMensaje('')
        },
      },
    )
  }

  return (
    <Dialogo abierto={abierto} onCerrar={onCerrar} titulo={`Compartir · ${nombre}`}>
      <form onSubmit={enviar} className="flex flex-col gap-4">
        <p className="text-sm text-texto-2">{QUE[tipo]}</p>
        <CampoTexto
          etiqueta="Correo de la otra persona"
          type="email"
          required
          value={correo}
          onChange={(e) => setCorreo(e.target.value)}
          autoFocus
          ayuda="Debe tener una cuenta de Krono. Recibirá un aviso para aceptarlo o rechazarlo."
        />
        <CampoTexto
          etiqueta="Mensaje (opcional)"
          maxLength={LIMITE_NOTA}
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
          ayuda={`${mensaje.length}/${LIMITE_NOTA}`}
        />

        {tipo === 'tarjeta' && (
          <div className="flex flex-col gap-1">
            <Casilla
              etiqueta="Incluir los montos de cada periodo"
              checked={incluirMonto}
              // Encender pide confirmación primero; apagar es inmediato
              onChange={(e) => (e.target.checked ? setAdvertencia(true) : setIncluirMonto(false))}
            />
            {incluirMonto && (
              <p className="flex items-center gap-1.5 text-xs text-corte-texto">
                <TriangleAlert className="size-3.5" aria-hidden />
                La otra persona verá cuánto debes en cada corte.
              </p>
            )}
          </div>
        )}

        {compartir.error && <MensajeError error={compartir.error} />}
        {enviadoA && (
          <p role="status" className="rounded-lg bg-pago-tinte px-3 py-2 text-sm text-pago-texto">
            Enviado a {enviadoA}. Te avisaremos cuando lo acepte o lo rechace.
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={onCerrar}>
            Cerrar
          </Boton>
          <Boton type="submit" icono={<Send className="size-4" />} disabled={compartir.isPending || !correo.trim()}>
            {compartir.isPending ? 'Enviando…' : 'Compartir'}
          </Boton>
        </div>
      </form>

      {yaCompartido.length > 0 && (
        <section className="mt-5 border-t border-borde pt-4">
          <h3 className="mb-2 text-sm font-medium">Ya lo compartiste con</h3>
          <ul className="flex flex-col gap-1">
            {yaCompartido.map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{c.destinatario_correo}</span>
                {c.incluir_monto && <Insignia tono="corte">Con montos</Insignia>}
                <Insignia tono={TONO_ESTADO[c.estado]}>{NOMBRE_ESTADO[c.estado]}</Insignia>
                <BotonIcono
                  etiqueta={`Dejar de compartir con ${c.destinatario_correo}`}
                  className="size-8"
                  onClick={() => confirm(`¿Dejar de compartir con ${c.destinatario_correo}? Dejará de verlo y le avisaremos.`) && quitar.mutate(c.id)}
                >
                  <X className="size-4" />
                </BotonIcono>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Dialogo
        abierto={advertencia}
        onCerrar={() => setAdvertencia(false)}
        titulo="¿Compartir tus montos?"
        pie={
          <>
            <Boton variante="secundario" onClick={() => setAdvertencia(false)}>
              No, solo las fechas
            </Boton>
            <Boton
              variante="peligro"
              onClick={() => {
                setIncluirMonto(true)
                setAdvertencia(false)
              }}
            >
              Sí, incluir montos
            </Boton>
          </>
        }
      >
        <div className="flex items-start gap-3 text-sm">
          <TriangleAlert className="size-8 shrink-0 text-corte" aria-hidden />
          <div className="flex flex-col gap-2">
            <p>
              La otra persona verá <strong>el total que debes en cada corte</strong> de esta tarjeta, y se actualizará cada vez que registres un
              gasto.
            </p>
            <p className="text-texto-2">No verá el detalle de tus gastos (conceptos ni comercios). Puedes dejar de compartir cuando quieras.</p>
            <p className="text-texto-2">Hazlo solo con alguien de total confianza.</p>
          </div>
        </div>
      </Dialogo>
    </Dialogo>
  )
}
