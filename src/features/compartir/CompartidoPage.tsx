import { useMemo, useState } from 'react'
import { Cake, Check, CreditCard, Inbox, KanbanSquare, ListTodo, Send, Timer, X } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Boton, BotonIcono, Cargando, EstadoVacio, Insignia, MensajeError, Panel, Segmentado } from '@/components/ui'
import { useQuery } from '@tanstack/react-query'
import { sinError, supabase } from '@/lib/supabase'
import type { Compartido, Recibido, TipoCompartido } from '@/types/database'
import { useCumpleanos } from '@/features/cumpleanos/api'
import { useEnfoque } from '@/features/enfoque/EnfoqueProvider'
import { useTableros } from '@/features/tableros/api'
import { useTarjetas } from '@/features/tarjetas/api'
import { useEnviados, useQuitarCompartido, useRecibidos, useResponder } from './api'
import { describirRecibido } from './describir'
import { NOMBRE_ESTADO, TONO_ESTADO } from './estados'
import { NotasCompartidas } from './NotasCompartidas'

type Vista = 'recibidos' | 'enviados'

const ICONO: Record<TipoCompartido, typeof Cake> = { cumpleanos: Cake, tarjeta: CreditCard, evento: ListTodo, tablero: KanbanSquare }

export function CompartidoPage() {
  const recibidos = useRecibidos()
  const pendientes = (recibidos.data ?? []).filter((r) => r.estado === 'pendiente').length
  const [vista, setVista] = useState<Vista>('recibidos')

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-display text-xl font-semibold">Compartido</h1>
        <Segmentado
          etiqueta="Vista"
          valor={vista}
          onCambio={setVista}
          opciones={[
            { valor: 'recibidos', etiqueta: pendientes ? `Recibidos (${pendientes})` : 'Recibidos' },
            { valor: 'enviados', etiqueta: 'Enviados' },
          ]}
        />
      </header>
      {vista === 'recibidos' ? <Recibidos /> : <Enviados />}
    </div>
  )
}

function Recibidos() {
  const { data, isPending, error } = useRecibidos()
  const responder = useResponder()
  const { enfocarEnCompartido } = useEnfoque()
  const navegar = useNavigate()

  if (isPending) return <Cargando />
  if (error) return <MensajeError error={error} />
  if (!data?.length)
    return (
      <Panel>
        <EstadoVacio
          icono={<Inbox className="size-8" />}
          titulo="Nadie te ha compartido nada"
          descripcion="Cuando alguien te comparta un cumpleaños, una tarjeta, una tarea o un tablero, aparecerá aquí para que lo aceptes o lo rechaces."
        />
      </Panel>
    )

  const pendientes = data.filter((r) => r.estado === 'pendiente')
  const aceptados = data.filter((r) => r.estado === 'aceptado')

  return (
    <div className="flex flex-col gap-4">
      {responder.error && <MensajeError error={responder.error} />}
      {pendientes.length > 0 && (
        <Panel>
          <h2 className="mb-3 font-display text-base font-semibold">Por responder</h2>
          <ul className="flex flex-col gap-3">
            {pendientes.map((r) => (
              <FilaRecibido key={r.id} r={r}>
                <div className="flex gap-2">
                  <Boton tamano="sm" icono={<Check className="size-4" />} disabled={responder.isPending} onClick={() => responder.mutate({ id: r.id, aceptar: true })}>
                    Aceptar
                  </Boton>
                  <Boton tamano="sm" variante="secundario" icono={<X className="size-4" />} disabled={responder.isPending} onClick={() => responder.mutate({ id: r.id, aceptar: false })}>
                    Rechazar
                  </Boton>
                </div>
              </FilaRecibido>
            ))}
          </ul>
        </Panel>
      )}

      {aceptados.length > 0 && (
        <Panel>
          <h2 className="mb-1 font-display text-base font-semibold">Aceptados</h2>
          <p className="mb-3 text-sm text-texto-2">Aparecen en tu calendario y en Hoy, marcados con quién te los compartió.</p>
          <ul className="flex flex-col gap-3">
            {aceptados.map((r) => (
              <FilaRecibido key={r.id} r={r}>
                <div className="flex flex-col gap-3">
                  {r.tipo === 'tablero' && r.datos && (
                    <Boton tamano="sm" variante="secundario" className="self-start" icono={<KanbanSquare className="size-4" />} onClick={() => void navegar(`/tablero?compartido=${r.id}`)}>
                      Ver tablero
                    </Boton>
                  )}
                  {r.tipo === 'evento' && r.datos && (
                    <>
                      {r.datos.estado !== 'completada' && (
                        <Boton
                          tamano="sm"
                          variante="secundario"
                          className="self-start"
                          icono={<Timer className="size-4" />}
                          onClick={() => {
                            enfocarEnCompartido(r.id)
                            void navegar('/enfoque')
                          }}
                        >
                          Enfocarme en esto
                        </Boton>
                      )}
                      <NotasCompartidas compartidoId={r.id} puedeEscribir />
                    </>
                  )}
                  <button
                    type="button"
                    className="self-start text-xs text-texto-2 underline-offset-2 hover:text-texto hover:underline"
                    onClick={() => confirm('¿Dejar de ver esto? Le avisaremos a quien te lo compartió.') && responder.mutate({ id: r.id, aceptar: false })}
                  >
                    Dejar de ver
                  </button>
                </div>
              </FilaRecibido>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  )
}

function FilaRecibido({ r, children }: { r: Recibido; children: React.ReactNode }) {
  const { titulo, detalle } = describirRecibido(r)
  const Icono = ICONO[r.tipo]
  return (
    <li className="flex gap-3 rounded-xl border border-borde bg-superficie p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-seleccion text-acento-texto">
        <Icono className="size-4" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <p className="text-xs text-texto-2">De {r.propietario_nombre}</p>
          <p className="font-medium">{titulo}</p>
          {detalle && <p className="text-sm text-texto-2">{detalle}</p>}
          {r.incluir_monto && <Insignia tono="corte" className="mt-1">Incluye montos</Insignia>}
          {r.mensaje && <p className="mt-1 rounded-lg bg-panel px-2.5 py-1.5 text-sm italic">“{r.mensaje}”</p>}
        </div>
        {children}
      </div>
    </li>
  )
}

/** Títulos de mis eventos compartidos (pueden ser juntas o tareas viejas fuera del tablero). */
function useTitulosEventos(ids: string[]) {
  return useQuery({
    queryKey: ['compartir', 'titulos', ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const filas = sinError(await supabase.from('eventos').select('id, titulo').in('id', ids))
      return new Map((filas ?? []).map((f) => [f.id, f.titulo]))
    },
  })
}

function Enviados() {
  const { data, isPending, error } = useEnviados()
  const quitar = useQuitarCompartido()
  const { data: cumpleanos } = useCumpleanos()
  const { data: tarjetas } = useTarjetas()
  const { data: tableros } = useTableros()
  const idsEventos = useMemo(() => (data ?? []).filter((c) => c.tipo === 'evento').map((c) => c.recurso_id), [data])
  const { data: titulos } = useTitulosEventos(idsEventos)

  const nombreDe = (c: Compartido) =>
    c.tipo === 'cumpleanos'
      ? `Cumpleaños de ${cumpleanos?.find((x) => x.id === c.recurso_id)?.nombre ?? '…'}`
      : c.tipo === 'tarjeta'
        ? (tarjetas?.find((x) => x.id === c.recurso_id)?.nombre ?? 'Tarjeta')
        : c.tipo === 'tablero'
          ? `Tablero ${tableros?.find((x) => x.id === c.recurso_id)?.nombre ?? ''}`
          : (titulos?.get(c.recurso_id) ?? 'Tarea')

  if (isPending) return <Cargando />
  if (error) return <MensajeError error={error} />
  if (!data?.length)
    return (
      <Panel>
        <EstadoVacio
          icono={<Send className="size-8" />}
          titulo="Todavía no compartes nada"
          descripcion="Abre un cumpleaños, una tarjeta, una tarea o un tablero y pulsa Compartir."
        />
      </Panel>
    )

  return (
    <Panel>
      {quitar.error && <MensajeError error={quitar.error} />}
      <ul className="flex flex-col gap-3">
        {data.map((c) => {
          const Icono = ICONO[c.tipo]
          return (
            <li key={c.id} className="flex gap-3 rounded-xl border border-borde bg-superficie p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-hover text-texto-2">
                <Icono className="size-4" aria-hidden />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{nombreDe(c)}</p>
                    <p className="truncate text-sm text-texto-2">Para {c.destinatario_correo}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Insignia tono={TONO_ESTADO[c.estado]}>{NOMBRE_ESTADO[c.estado]}</Insignia>
                      {c.incluir_monto && <Insignia tono="corte">Con montos</Insignia>}
                    </div>
                  </div>
                  <BotonIcono
                    etiqueta={`Dejar de compartir "${nombreDe(c)}" con ${c.destinatario_correo}`}
                    onClick={() => confirm(`¿Dejar de compartir "${nombreDe(c)}" con ${c.destinatario_correo}? Le avisaremos.`) && quitar.mutate(c.id)}
                  >
                    <X className="size-4" />
                  </BotonIcono>
                </div>
                {c.tipo === 'evento' && c.estado === 'aceptado' && <NotasCompartidas compartidoId={c.id} puedeEscribir={false} />}
              </div>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
