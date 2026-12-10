import { useState, type FormEvent } from 'react'
import { Boton, CampoTexto, Dialogo, MensajeError } from '@/components/ui'
import type { Tablero } from '@/types/database'
import { useGuardarTablero } from './api'

interface Props {
  abierto: boolean
  onCerrar: () => void
  tablero?: Tablero | null
  onGuardado?: (t: Tablero) => void
}

/** Crear un tablero o cambiarle el nombre. */
export function TableroDialogo(props: Props) {
  return props.abierto ? <Formulario key={props.tablero?.id ?? 'nuevo'} {...props} /> : null
}

function Formulario({ abierto, onCerrar, tablero, onGuardado }: Props) {
  const [nombre, setNombre] = useState(tablero?.nombre ?? '')
  const guardar = useGuardarTablero()

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim()) return
    guardar.mutate(
      { id: tablero?.id, nombre },
      {
        onSuccess: (t) => {
          if (t) onGuardado?.(t)
          onCerrar()
        },
      },
    )
  }

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={tablero ? 'Renombrar tablero' : 'Nuevo tablero'}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="form-tablero" disabled={guardar.isPending || !nombre.trim()}>
            Guardar
          </Boton>
        </>
      }
    >
      <form id="form-tablero" onSubmit={enviar} className="flex flex-col gap-4">
        <CampoTexto
          etiqueta="Nombre"
          required
          maxLength={60}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          autoFocus
          placeholder="Trabajo, Casa, Mudanza…"
        />
        {guardar.error && <MensajeError error={guardar.error} />}
      </form>
    </Dialogo>
  )
}
