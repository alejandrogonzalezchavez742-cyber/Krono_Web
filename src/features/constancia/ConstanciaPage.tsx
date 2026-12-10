import { useState } from 'react'
import { Plus, Repeat } from 'lucide-react'
import { Boton, Cargando, EncabezadoPanel, EstadoVacio, MensajeError, Panel } from '@/components/ui'
import { hoyISO, sumarDias } from '@/lib/fechas'
import { formatoDuracion } from '@/lib/formato'
import type { Habito } from '@/types/database'
import { DIAS_HISTORIAL, useConstancia } from './api'
import { HabitoDialogo } from './HabitoDialogo'
import { HabitoFila } from './HabitoFila'
import { MapaConstancia } from './MapaConstancia'
import { useHabitosConAvance } from './useHabitosConAvance'

export function ConstanciaPage() {
  const { lista, cargando, error } = useHabitosConAvance()
  const constancia = useConstancia(sumarDias(hoyISO(), -DIAS_HISTORIAL))
  const [editando, setEditando] = useState<Habito | null | undefined>(undefined)

  const ultimos30 = (constancia.data ?? []).filter((d) => d.fecha >= sumarDias(hoyISO(), -29))
  const diasActivos = ultimos30.filter((d) => d.minutos_enfoque || d.tareas_completadas || d.habitos_cumplidos).length
  const minutos = ultimos30.reduce((s, d) => s + d.minutos_enfoque, 0)
  const tareas = ultimos30.reduce((s, d) => s + d.tareas_completadas, 0)

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-xl font-semibold">Constancia</h1>

      <div className="grid gap-4 sm:grid-cols-3">
        <Dato titulo="Días activos" valor={`${diasActivos} de 30`} />
        <Dato titulo="Enfoque en 30 días" valor={formatoDuracion(minutos * 60)} />
        <Dato titulo="Tareas completadas" valor={String(tareas)} />
      </div>

      <Panel>
        <EncabezadoPanel titulo="Tu ritmo" descripcion="Enfoque, tareas completadas y hábitos cumplidos, día por día." />
        {constancia.error ? <MensajeError error={constancia.error} /> : <MapaConstancia datos={constancia.data ?? []} />}
      </Panel>

      <Panel>
        <EncabezadoPanel
          titulo="Hábitos"
          accion={
            <Boton tamano="sm" icono={<Plus className="size-4" />} onClick={() => setEditando(null)}>
              Nuevo hábito
            </Boton>
          }
        />
        {error && <MensajeError error={error} />}
        {cargando ? (
          <Cargando />
        ) : lista.length ? (
          <ul className="-mx-2">
            {lista.map((item) => (
              <HabitoFila key={item.habito.id} item={item} onEditar={() => setEditando(item.habito)} />
            ))}
          </ul>
        ) : (
          <EstadoVacio
            icono={<Repeat className="size-8" />}
            titulo="Todavía no tienes hábitos"
            descripcion="Un hábito puede cumplirse marcándolo o sumando minutos de enfoque en el temporizador."
          />
        )}
      </Panel>

      <HabitoDialogo abierto={editando !== undefined} habito={editando} onCerrar={() => setEditando(undefined)} />
    </div>
  )
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <Panel className="py-4">
      <p className="text-sm text-texto-2">{titulo}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular">{valor}</p>
    </Panel>
  )
}
