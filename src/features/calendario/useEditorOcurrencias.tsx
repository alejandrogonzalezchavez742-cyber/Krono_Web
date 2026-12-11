import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { Cumpleanos, EstadoEvento, Evento, FechaISO } from '@/types/database'
import { CumpleanosDialogo } from '@/features/cumpleanos/CumpleanosDialogo'
import { EventoDialogo } from '@/features/eventos/EventoDialogo'
import type { Ocurrencia } from './ocurrencias'

type Editor =
  | { tipo: 'evento'; evento: Evento | null; fecha?: FechaISO | null; estado?: EstadoEvento; tablero?: string | null }
  | { tipo: 'cumpleanos'; cumpleanos: Cumpleanos | null }
  | null

/**
 * Abre el formulario adecuado para cada ocurrencia. Lo comparten Hoy,
 * el calendario y el tablero, así que editar se siente igual en todas partes.
 */
export function useEditorOcurrencias() {
  const [editor, setEditor] = useState<Editor>(null)
  const navegar = useNavigate()
  const cerrar = () => setEditor(null)

  const abrir = (o: Ocurrencia) => {
    if (o.origen.tipo === 'evento') setEditor({ tipo: 'evento', evento: o.origen.evento })
    else if (o.origen.tipo === 'cumpleanos') setEditor({ tipo: 'cumpleanos', cumpleanos: o.origen.cumpleanos })
    else if (o.origen.tipo === 'tarjeta') {
      const ruta = o.origen.tarjeta.tipo === 'persona' ? '/deudas' : '/tarjetas'
      void navegar(`${ruta}?tarjeta=${o.origen.tarjeta.id}&fecha=${o.fecha}`)
    }
    else void navegar('/compartido')
  }

  const nuevoEvento = (fecha?: FechaISO | null, estado?: EstadoEvento, tablero?: string | null) =>
    setEditor({ tipo: 'evento', evento: null, fecha, estado, tablero })
  const editarEvento = (evento: Evento) => setEditor({ tipo: 'evento', evento })
  const nuevoCumpleanos = () => setEditor({ tipo: 'cumpleanos', cumpleanos: null })

  const dialogos = (
    <>
      <EventoDialogo
        abierto={editor?.tipo === 'evento'}
        onCerrar={cerrar}
        evento={editor?.tipo === 'evento' ? editor.evento : null}
        fechaInicial={editor?.tipo === 'evento' ? editor.fecha : null}
        estadoInicial={editor?.tipo === 'evento' ? editor.estado : undefined}
        tableroInicial={editor?.tipo === 'evento' ? editor.tablero : null}
      />
      <CumpleanosDialogo abierto={editor?.tipo === 'cumpleanos'} onCerrar={cerrar} cumpleanos={editor?.tipo === 'cumpleanos' ? editor.cumpleanos : null} />
    </>
  )

  return { abrir, nuevoEvento, editarEvento, nuevoCumpleanos, dialogos }
}
