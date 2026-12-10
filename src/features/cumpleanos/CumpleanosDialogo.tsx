import { useState, type FormEvent } from 'react'
import { Share2, Trash2 } from 'lucide-react'
import { Boton, CampoArea, CampoSelector, CampoTexto, Casilla, Dialogo, MensajeError } from '@/components/ui'
import type { Cumpleanos } from '@/types/database'
import { useContactos } from '@/features/directorio/api'
import { CompartirDialogo } from '@/features/compartir/CompartirDialogo'
import { useEliminarCumpleanos, useGuardarCumpleanos } from './api'

interface Props {
  abierto: boolean
  onCerrar: () => void
  cumpleanos?: Cumpleanos | null
  /** Para crear el cumpleaños desde un contacto del directorio */
  contactoInicial?: { id: string; nombre: string } | null
}

/** Sin año conocido se guarda con un año de referencia (2000, bisiesto) y no se muestra la edad. */
const ANIO_REFERENCIA = 2000

export function CumpleanosDialogo(props: Props) {
  return props.abierto ? <Formulario key={props.cumpleanos?.id ?? props.contactoInicial?.id ?? 'nuevo'} {...props} /> : null
}

function Formulario({ abierto, onCerrar, cumpleanos, contactoInicial }: Props) {
  const [nombre, setNombre] = useState(cumpleanos?.nombre ?? contactoInicial?.nombre ?? '')
  const [fecha, setFecha] = useState(cumpleanos?.fecha_nacimiento ?? '')
  const [anioConocido, setAnioConocido] = useState(cumpleanos?.anio_conocido ?? true)
  const [contactoId, setContactoId] = useState(cumpleanos?.contacto_id ?? contactoInicial?.id ?? '')
  const [notas, setNotas] = useState(cumpleanos?.notas ?? '')
  const { data: contactos } = useContactos()
  const guardar = useGuardarCumpleanos()
  const eliminar = useEliminarCumpleanos()
  const [compartiendo, setCompartiendo] = useState(false)

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim() || !fecha) return
    const fechaFinal = anioConocido ? fecha : `${ANIO_REFERENCIA}${fecha.slice(4)}`
    guardar.mutate(
      {
        id: cumpleanos?.id,
        datos: { nombre: nombre.trim(), fecha_nacimiento: fechaFinal, anio_conocido: anioConocido, contacto_id: contactoId || null, notas: notas.trim() || null },
      },
      { onSuccess: onCerrar },
    )
  }

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={cumpleanos ? 'Editar cumpleaños' : 'Nuevo cumpleaños'}
      pie={
        <>
          {cumpleanos && (
            <>
              <Boton
                variante="peligro"
                icono={<Trash2 className="size-4" />}
                onClick={() => confirm(`¿Eliminar el cumpleaños de ${cumpleanos.nombre} de todos los años?`) && eliminar.mutate(cumpleanos.id, { onSuccess: onCerrar })}
              >
                Eliminar
              </Boton>
              <Boton variante="secundario" className="mr-auto" icono={<Share2 className="size-4" />} onClick={() => setCompartiendo(true)}>
                Compartir
              </Boton>
            </>
          )}
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="form-cumple" disabled={guardar.isPending || !nombre.trim() || !fecha}>
            Guardar
          </Boton>
        </>
      }
    >
      <form id="form-cumple" onSubmit={enviar} className="flex flex-col gap-4">
        <CampoTexto etiqueta="Nombre" required maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
        <CampoTexto
          etiqueta="Fecha de nacimiento"
          type="date"
          required
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          ayuda={anioConocido ? 'Se repite cada año y muestra la edad que cumple.' : 'Elige cualquier año: solo se usan el día y el mes.'}
        />
        <Casilla etiqueta="Sé el año de nacimiento" checked={anioConocido} onChange={(e) => setAnioConocido(e.target.checked)} />
        <CampoSelector etiqueta="Contacto del directorio" value={contactoId} onChange={(e) => setContactoId(e.target.value)}>
          <option value="">Sin vincular</option>
          {contactos?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </CampoSelector>
        <CampoArea etiqueta="Notas" value={notas} onChange={(e) => setNotas(e.target.value)} />
        {(guardar.error || eliminar.error) && <MensajeError error={guardar.error ?? eliminar.error} />}
      </form>
      {cumpleanos && (
        <CompartirDialogo
          abierto={compartiendo}
          onCerrar={() => setCompartiendo(false)}
          tipo="cumpleanos"
          recursoId={cumpleanos.id}
          nombre={`Cumpleaños de ${cumpleanos.nombre}`}
        />
      )}
    </Dialogo>
  )
}
