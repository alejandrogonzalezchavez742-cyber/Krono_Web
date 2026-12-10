import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Boton, CampoArea, CampoSelector, CampoTexto, Casilla, Dialogo, MensajeError, Segmentado } from '@/components/ui'
import type { Contexto, EstadoEvento, Evento, FechaISO, Prioridad, TipoEvento } from '@/types/database'
import { useEliminarEvento, useGuardarEvento } from './api'
import { CONTEXTOS, ESTADOS, PRIORIDADES } from './opciones'

interface Props {
  abierto: boolean
  onCerrar: () => void
  /** Si se da, se edita; si no, se crea */
  evento?: Evento | null
  fechaInicial?: FechaISO | null
  estadoInicial?: EstadoEvento
}

export function EventoDialogo(props: Props) {
  // La llave reinicia el formulario cada vez que se abre con otro evento
  return props.abierto ? <Formulario key={props.evento?.id ?? 'nuevo'} {...props} /> : null
}

function Formulario({ abierto, onCerrar, evento, fechaInicial, estadoInicial = 'por_hacer' }: Props) {
  const [tipo, setTipo] = useState<TipoEvento>(evento?.tipo ?? 'tarea')
  const [titulo, setTitulo] = useState(evento?.titulo ?? '')
  const [notas, setNotas] = useState(evento?.notas ?? '')
  const [fecha, setFecha] = useState(evento ? (evento.fecha ?? '') : (fechaInicial ?? ''))
  const [hora, setHora] = useState(evento?.hora?.slice(0, 5) ?? '')
  const [contexto, setContexto] = useState<Contexto | ''>(evento?.contexto ?? '')
  const [prioridad, setPrioridad] = useState<Prioridad>(evento?.prioridad ?? 'media')
  const [estado, setEstado] = useState<EstadoEvento>(evento?.estado ?? estadoInicial)
  const [pomodoros, setPomodoros] = useState(evento?.pomodoros_estimados?.toString() ?? '')
  const [alarma, setAlarma] = useState(evento?.alarma_activa ?? false)
  const guardar = useGuardarEvento()
  const eliminar = useEliminarEvento()

  const esJunta = tipo === 'junta'
  const faltaJunta = esJunta && (!fecha || !hora || !contexto)
  const faltaAlarma = alarma && (!fecha || !hora)

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!titulo.trim() || faltaJunta || faltaAlarma) return
    guardar.mutate(
      {
        id: evento?.id,
        datos: {
          tipo,
          titulo: titulo.trim(),
          notas: notas.trim() || null,
          fecha: fecha || null,
          hora: hora || null,
          contexto: contexto || null,
          prioridad,
          estado,
          pomodoros_estimados: pomodoros ? Number(pomodoros) : null,
          alarma_activa: alarma,
          // Si cambió la hora de la alarma, debe volver a sonar
          alarma_notificada_en:
            evento && evento.hora?.slice(0, 5) === hora && evento.fecha === (fecha || null) ? evento.alarma_notificada_en : null,
        },
      },
      { onSuccess: onCerrar },
    )
  }

  function borrar() {
    if (!evento || !confirm(`¿Eliminar "${evento.titulo}"? Su tiempo de enfoque se conserva en tu constancia.`)) return
    eliminar.mutate(evento.id, { onSuccess: onCerrar })
  }

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={evento ? 'Editar' : esJunta ? 'Nueva junta' : 'Nueva tarea'}
      pie={
        <>
          {evento && (
            <Boton variante="peligro" icono={<Trash2 className="size-4" />} onClick={borrar} className="mr-auto">
              Eliminar
            </Boton>
          )}
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="form-evento" disabled={guardar.isPending || !titulo.trim() || faltaJunta || faltaAlarma}>
            {guardar.isPending ? 'Guardando…' : 'Guardar'}
          </Boton>
        </>
      }
    >
      <form id="form-evento" onSubmit={enviar} className="flex flex-col gap-4">
        <Segmentado
          etiqueta="Tipo"
          valor={tipo}
          onCambio={(t) => {
            setTipo(t)
            if (t === 'junta') setAlarma(true)
          }}
          opciones={[
            { valor: 'tarea', etiqueta: 'Tarea' },
            { valor: 'junta', etiqueta: 'Junta' },
          ]}
        />
        <CampoTexto etiqueta={esJunta ? 'Nombre de la junta' : 'Título'} required maxLength={150} value={titulo} onChange={(e) => setTitulo(e.target.value)} autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <CampoTexto
            etiqueta="Fecha"
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            required={esJunta}
            ayuda={!esJunta && !fecha ? 'Sin fecha queda solo en el tablero.' : undefined}
          />
          <CampoTexto etiqueta="Hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} required={esJunta || alarma} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <CampoSelector etiqueta="Contexto" value={contexto} onChange={(e) => setContexto(e.target.value as Contexto | '')} required={esJunta}>
            <option value="">{esJunta ? 'Elige uno' : 'Sin contexto'}</option>
            {CONTEXTOS.map((c) => (
              <option key={c.valor} value={c.valor}>
                {c.etiqueta}
              </option>
            ))}
          </CampoSelector>
          <CampoSelector etiqueta="Prioridad" value={prioridad} onChange={(e) => setPrioridad(e.target.value as Prioridad)}>
            {PRIORIDADES.map((p) => (
              <option key={p.valor} value={p.valor}>
                {p.etiqueta}
              </option>
            ))}
          </CampoSelector>
        </div>
        {!esJunta && (
          <div className="grid grid-cols-2 gap-3">
            <CampoSelector etiqueta="Estado" value={estado} onChange={(e) => setEstado(e.target.value as EstadoEvento)}>
              {ESTADOS.map((s) => (
                <option key={s.valor} value={s.valor}>
                  {s.etiqueta}
                </option>
              ))}
            </CampoSelector>
            <CampoTexto
              etiqueta="Pomodoros estimados"
              type="number"
              min={1}
              max={40}
              value={pomodoros}
              onChange={(e) => setPomodoros(e.target.value)}
              placeholder="Opcional"
            />
          </div>
        )}
        <CampoArea etiqueta="Notas" value={notas} onChange={(e) => setNotas(e.target.value)} />
        <Casilla etiqueta="Avisarme a la hora indicada" checked={alarma} onChange={(e) => setAlarma(e.target.checked)} />
        {faltaJunta && <p className="text-xs text-texto-2">Una junta necesita fecha, hora y contexto.</p>}
        {!faltaJunta && faltaAlarma && <p className="text-xs text-texto-2">La alarma necesita fecha y hora.</p>}
        {(guardar.error || eliminar.error) && <MensajeError error={guardar.error ?? eliminar.error} />}
      </form>
    </Dialogo>
  )
}
