import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Boton, CampoArea, CampoSelector, CampoTexto, Dialogo, MensajeError } from '@/components/ui'
import type { CategoriaContacto, Contacto } from '@/types/database'
import { useEliminarContacto, useGuardarContacto } from './api'
import { CATEGORIAS_CONTACTO } from './categorias'

interface Props {
  abierto: boolean
  onCerrar: () => void
  contacto?: Contacto | null
}

export function ContactoDialogo(props: Props) {
  return props.abierto ? <Formulario key={props.contacto?.id ?? 'nuevo'} {...props} /> : null
}

function Formulario({ abierto, onCerrar, contacto }: Props) {
  const [nombre, setNombre] = useState(contacto?.nombre ?? '')
  const [telefono, setTelefono] = useState(contacto?.telefono ?? '')
  const [categoria, setCategoria] = useState<CategoriaContacto>(contacto?.categoria ?? 'generales')
  const [notas, setNotas] = useState(contacto?.notas ?? '')
  const guardar = useGuardarContacto()
  const eliminar = useEliminarContacto()

  function enviar(e: FormEvent) {
    e.preventDefault()
    guardar.mutate(
      { id: contacto?.id, datos: { nombre: nombre.trim(), telefono: telefono.trim(), categoria, notas: notas.trim() || null } },
      { onSuccess: onCerrar },
    )
  }

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={contacto ? 'Editar contacto' : 'Nuevo contacto'}
      pie={
        <>
          {contacto && (
            <Boton
              variante="peligro"
              className="mr-auto"
              icono={<Trash2 className="size-4" />}
              onClick={() => confirm(`¿Eliminar a ${contacto.nombre}? Su cumpleaños, si lo tiene, se conserva.`) && eliminar.mutate(contacto.id, { onSuccess: onCerrar })}
            >
              Eliminar
            </Boton>
          )}
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="form-contacto" disabled={guardar.isPending}>
            Guardar
          </Boton>
        </>
      }
    >
      <form id="form-contacto" onSubmit={enviar} className="flex flex-col gap-4">
        <CampoTexto etiqueta="Nombre" required maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
        <CampoTexto etiqueta="Teléfono" type="tel" required maxLength={30} value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        <CampoSelector etiqueta="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaContacto)}>
          {CATEGORIAS_CONTACTO.map((c) => (
            <option key={c.valor} value={c.valor}>
              {c.etiqueta}
            </option>
          ))}
        </CampoSelector>
        <CampoArea etiqueta="Notas" value={notas} onChange={(e) => setNotas(e.target.value)} />
        {(guardar.error || eliminar.error) && <MensajeError error={guardar.error ?? eliminar.error} />}
      </form>
    </Dialogo>
  )
}
