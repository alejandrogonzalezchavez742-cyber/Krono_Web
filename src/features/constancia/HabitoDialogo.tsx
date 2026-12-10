import { useState, type FormEvent } from 'react'
import { Archive } from 'lucide-react'
import { Boton, CampoArea, CampoSelector, CampoTexto, Dialogo, MensajeError } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { Contexto, Habito } from '@/types/database'
import { CONTEXTOS } from '@/features/eventos/opciones'
import { useArchivarHabito, useGuardarHabito } from './api'

const DIAS = [
  { n: 1, e: 'L', nombre: 'lunes' },
  { n: 2, e: 'M', nombre: 'martes' },
  { n: 3, e: 'M', nombre: 'miércoles' },
  { n: 4, e: 'J', nombre: 'jueves' },
  { n: 5, e: 'V', nombre: 'viernes' },
  { n: 6, e: 'S', nombre: 'sábado' },
  { n: 0, e: 'D', nombre: 'domingo' },
]

interface Props {
  abierto: boolean
  onCerrar: () => void
  habito?: Habito | null
}

export function HabitoDialogo(props: Props) {
  return props.abierto ? <Formulario key={props.habito?.id ?? 'nuevo'} {...props} /> : null
}

function Formulario({ abierto, onCerrar, habito }: Props) {
  const [nombre, setNombre] = useState(habito?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(habito?.descripcion ?? '')
  const [dias, setDias] = useState<number[]>(habito?.dias_semana ?? [0, 1, 2, 3, 4, 5, 6])
  const [meta, setMeta] = useState(String(habito?.meta_diaria ?? 1))
  const [minutos, setMinutos] = useState(habito?.minutos_enfoque_meta?.toString() ?? '')
  const [contexto, setContexto] = useState<Contexto | ''>(habito?.contexto ?? '')
  const guardar = useGuardarHabito()
  const archivar = useArchivarHabito()

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim() || !dias.length) return
    guardar.mutate(
      {
        id: habito?.id,
        datos: {
          nombre: nombre.trim(),
          descripcion: descripcion.trim() || null,
          dias_semana: [...dias].sort(),
          meta_diaria: Number(meta) || 1,
          minutos_enfoque_meta: minutos ? Number(minutos) : null,
          contexto: contexto || null,
        },
      },
      { onSuccess: onCerrar },
    )
  }

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={habito ? 'Editar hábito' : 'Nuevo hábito'}
      pie={
        <>
          {habito && (
            <Boton
              variante="secundario"
              className="mr-auto"
              icono={<Archive className="size-4" />}
              onClick={() => confirm(`¿Archivar "${habito.nombre}"? Su historial se conserva en tu constancia.`) && archivar.mutate(habito.id, { onSuccess: onCerrar })}
            >
              Archivar
            </Boton>
          )}
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="form-habito" disabled={guardar.isPending || !nombre.trim() || !dias.length}>
            Guardar
          </Boton>
        </>
      }
    >
      <form id="form-habito" onSubmit={enviar} className="flex flex-col gap-4">
        <CampoTexto etiqueta="Nombre" required maxLength={100} value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus placeholder="Leer, correr, meditar…" />
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Días</legend>
          <div className="flex gap-1.5">
            {DIAS.map((d) => {
              const activo = dias.includes(d.n)
              return (
                <button
                  key={d.n}
                  type="button"
                  aria-pressed={activo}
                  aria-label={d.nombre}
                  onClick={() => setDias(activo ? dias.filter((x) => x !== d.n) : [...dias, d.n])}
                  className={cn('size-9 rounded-full text-sm font-medium transition-colors', activo ? 'bg-acento text-sobre-acento' : 'bg-hover text-texto-2')}
                >
                  {d.e}
                </button>
              )
            })}
          </div>
          {!dias.length && <p className="mt-1 text-xs text-tarea-texto">Elige al menos un día.</p>}
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <CampoTexto etiqueta="Veces por día" type="number" min={1} max={100} value={meta} onChange={(e) => setMeta(e.target.value)} />
          <CampoTexto
            etiqueta="O minutos de enfoque"
            type="number"
            min={1}
            max={600}
            value={minutos}
            onChange={(e) => setMinutos(e.target.value)}
            placeholder="Opcional"
          />
        </div>
        <p className="-mt-2 text-xs text-texto-2">
          Con minutos de enfoque, el hábito se cumple solo cuando sumas ese tiempo en el temporizador vinculado a él.
        </p>
        <CampoSelector etiqueta="Contexto" value={contexto} onChange={(e) => setContexto(e.target.value as Contexto | '')}>
          <option value="">Sin contexto</option>
          {CONTEXTOS.map((c) => (
            <option key={c.valor} value={c.valor}>
              {c.etiqueta}
            </option>
          ))}
        </CampoSelector>
        <CampoArea etiqueta="Descripción" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
        {(guardar.error || archivar.error) && <MensajeError error={guardar.error ?? archivar.error} />}
      </form>
    </Dialogo>
  )
}
