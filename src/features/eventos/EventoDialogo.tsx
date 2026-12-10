import { useState, type FormEvent } from 'react'
import { Share2, Trash2 } from 'lucide-react'
import { Boton, CampoArea, CampoSelector, CampoTexto, Casilla, Dialogo, MensajeError, Segmentado } from '@/components/ui'
import type { Contexto, EstadoEvento, Evento, FechaISO, Prioridad, TipoEvento } from '@/types/database'
import { CompartirDialogo } from '@/features/compartir/CompartirDialogo'
import { asegurarTablero, useTableros } from '@/features/tableros/api'
import { useEliminarEvento, useGuardarEvento } from './api'
import { CONTEXTOS, ESTADOS, PRIORIDADES } from './opciones'

interface Props {
  abierto: boolean
  onCerrar: () => void
  /** Si se da, se edita; si no, se crea */
  evento?: Evento | null
  fechaInicial?: FechaISO | null
  estadoInicial?: EstadoEvento
  /** Tablero donde se crea la tarea */
  tableroInicial?: string | null
}

export function EventoDialogo(props: Props) {
  // La llave reinicia el formulario cada vez que se abre con otro evento
  return props.abierto ? <Formulario key={props.evento?.id ?? 'nuevo'} {...props} /> : null
}

function Formulario({ abierto, onCerrar, evento, fechaInicial, estadoInicial = 'por_hacer', tableroInicial }: Props) {
  const { data: tableros } = useTableros()
  const [tipo, setTipo] = useState<TipoEvento>(evento?.tipo ?? 'tarea')
  const [titulo, setTitulo] = useState(evento?.titulo ?? '')
  const [notas, setNotas] = useState(evento?.notas ?? '')
  const [fecha, setFecha] = useState(evento ? (evento.fecha ?? '') : (fechaInicial ?? ''))
  const [hora, setHora] = useState(evento?.hora?.slice(0, 5) ?? '')
  const [contexto, setContexto] = useState<Contexto | ''>(evento?.contexto ?? '')
  const [prioridad, setPrioridad] = useState<Prioridad>(evento?.prioridad ?? 'media')
  const [estado, setEstado] = useState<EstadoEvento>(evento?.estado ?? estadoInicial)
  const [tableroElegido, setTableroElegido] = useState(evento?.tablero_id ?? tableroInicial ?? '')
  const [conEnfoque, setConEnfoque] = useState(evento?.con_enfoque ?? false)
  // Toda tarea tiene hora límite: por defecto avisa al llegar
  const [alarma, setAlarma] = useState(evento?.alarma_activa ?? true)
  const [preparando, setPreparando] = useState(false)
  const guardar = useGuardarEvento()
  const eliminar = useEliminarEvento()
  const [compartiendo, setCompartiendo] = useState(false)

  const esJunta = tipo === 'junta'
  // Sin elección explícita, la tarea va al primer tablero abierto
  const tableroId = tableroElegido || tableros?.find((t) => !t.terminado)?.id || tableros?.[0]?.id || ''
  // Juntas: fecha, hora y contexto. Tareas: fecha y hora límite.
  const faltaJunta = esJunta && (!fecha || !hora || !contexto)
  const faltaLimite = !esJunta && (!fecha || !hora)
  const incompleto = !titulo.trim() || faltaJunta || faltaLimite

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (incompleto) return
    let tablero: string | null = null
    if (!esJunta) {
      // Si todavía no hay tableros, se crea "Mi tablero"
      setPreparando(true)
      try {
        tablero = tableroId || (await asegurarTablero())
      } finally {
        setPreparando(false)
      }
    }
    guardar.mutate(
      {
        id: evento?.id,
        datos: {
          tipo,
          tablero_id: tablero,
          titulo: titulo.trim(),
          notas: notas.trim() || null,
          fecha: fecha || null,
          hora: hora || null,
          contexto: contexto || null,
          prioridad,
          estado: esJunta ? 'por_hacer' : estado,
          con_enfoque: !esJunta && conEnfoque,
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
            <>
              <Boton variante="peligro" icono={<Trash2 className="size-4" />} onClick={borrar}>
                Eliminar
              </Boton>
              <Boton variante="secundario" icono={<Share2 className="size-4" />} onClick={() => setCompartiendo(true)} className="mr-auto">
                Compartir
              </Boton>
            </>
          )}
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="form-evento" disabled={guardar.isPending || preparando || incompleto}>
            {guardar.isPending || preparando ? 'Guardando…' : 'Guardar'}
          </Boton>
        </>
      }
    >
      <form id="form-evento" onSubmit={enviar} className="flex flex-col gap-4">
        {!evento && (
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
        )}
        <CampoTexto etiqueta={esJunta ? 'Nombre de la junta' : 'Título'} required maxLength={150} value={titulo} onChange={(e) => setTitulo(e.target.value)} autoFocus />

        {!esJunta && (tableros?.length ?? 0) > 0 && (
          <CampoSelector etiqueta="Tablero" value={tableroId} onChange={(e) => setTableroElegido(e.target.value)}>
            {tableros!.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
                {t.terminado ? ' (terminado)' : ''}
              </option>
            ))}
          </CampoSelector>
        )}

        <div className="grid grid-cols-2 gap-3">
          <CampoTexto etiqueta={esJunta ? 'Fecha' : 'Fecha límite'} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
          <CampoTexto etiqueta={esJunta ? 'Hora' : 'Hora límite'} type="time" value={hora} onChange={(e) => setHora(e.target.value)} required />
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
          <CampoSelector etiqueta="Estado" value={estado} onChange={(e) => setEstado(e.target.value as EstadoEvento)}>
            {ESTADOS.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.etiqueta}
              </option>
            ))}
          </CampoSelector>
        )}
        <CampoArea etiqueta="Notas" value={notas} onChange={(e) => setNotas(e.target.value)} />
        {!esJunta && (
          <Casilla
            etiqueta="Usar enfoque en esta tarea (muestra el temporizador en la tarjeta)"
            checked={conEnfoque}
            onChange={(e) => setConEnfoque(e.target.checked)}
          />
        )}
        <Casilla etiqueta={esJunta ? 'Avisarme a la hora de la junta' : 'Avisarme a la hora límite'} checked={alarma} onChange={(e) => setAlarma(e.target.checked)} />
        {faltaJunta && <p className="text-xs text-texto-2">Una junta necesita fecha, hora y contexto.</p>}
        {faltaLimite && <p className="text-xs text-texto-2">Cada tarea necesita fecha y hora límite.</p>}
        {(guardar.error || eliminar.error) && <MensajeError error={guardar.error ?? eliminar.error} />}
      </form>
      {evento && (
        <CompartirDialogo abierto={compartiendo} onCerrar={() => setCompartiendo(false)} tipo="evento" recursoId={evento.id} nombre={evento.titulo} />
      )}
    </Dialogo>
  )
}
