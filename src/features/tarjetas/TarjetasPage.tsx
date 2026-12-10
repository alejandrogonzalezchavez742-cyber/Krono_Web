import { useEffect, useMemo, useState } from 'react'
import { CircleCheck, ChevronLeft, Share2, ChevronRight, CreditCard, Pencil, Plus } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { Boton, BotonIcono, Cargando, EstadoVacio, Insignia, MensajeError, Panel } from '@/components/ui'
import { cn } from '@/lib/cn'
import { diasEntre, hoyISO, sumarDias } from '@/lib/fechas'
import { formatoDiaMes, formatoMoneda } from '@/lib/formato'
import type { Gasto, Tarjeta } from '@/types/database'
import { useGastosRango, useTarjetas } from './api'
import { CompartirDialogo } from '@/features/compartir/CompartirDialogo'
import { AlertaTarjetas } from './AlertaTarjetas'
import { AvisoDatosSensibles } from './AvisoDatosSensibles'
import { GastoDialogo } from './GastoDialogo'
import { desplazarPeriodo, gastosDelPeriodo, periodoQueContiene, totalDe, type Periodo } from './periodos'
import { TarjetaDialogo } from './TarjetaDialogo'

/** Meses de gastos que se traen de una vez, para navegar periodos sin esperar. */
const MESES_GASTOS = 13

export function TarjetasPage() {
  const hoy = hoyISO()
  const [params, setParams] = useSearchParams()
  const tarjetas = useTarjetas()
  const gastos = useGastosRango(sumarDias(hoy, -MESES_GASTOS * 31), sumarDias(hoy, 62))
  const [editTarjeta, setEditTarjeta] = useState<Tarjeta | null | undefined>(undefined)
  const [editGasto, setEditGasto] = useState<Gasto | null | undefined>(undefined)
  // Periodo elegido, como desplazamiento en meses desde el que contiene la fecha base
  const [desplazamiento, setDesplazamiento] = useState(0)
  const [guardada, setGuardada] = useState(false)
  const [compartiendo, setCompartiendo] = useState(false)

  // El mensaje de "guardada" se retira solo
  useEffect(() => {
    if (!guardada) return
    const id = window.setTimeout(() => setGuardada(false), 8000)
    return () => window.clearTimeout(id)
  }, [guardada])

  const lista = tarjetas.data ?? []
  const seleccionada = lista.find((t) => t.id === params.get('tarjeta')) ?? lista[0] ?? null
  const fechaBase = params.get('fecha') ?? hoy

  const periodo: Periodo | null = useMemo(() => {
    if (!seleccionada) return null
    return desplazarPeriodo(seleccionada, periodoQueContiene(seleccionada, fechaBase), desplazamiento)
  }, [seleccionada, fechaBase, desplazamiento])

  // El periodo elegido se pide aparte: así se puede navegar a cualquier fecha
  const gastosPeriodo = useGastosRango(periodo?.inicio ?? hoy, periodo?.corte ?? hoy)
  const delPeriodo = seleccionada && periodo ? gastosDelPeriodo(gastosPeriodo.data ?? [], seleccionada.id, periodo) : []

  const elegir = (t: Tarjeta) => {
    setDesplazamiento(0)
    setParams({ tarjeta: t.id })
  }

  if (tarjetas.isPending) return <Cargando />

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-display text-xl font-semibold">Tarjetas y gastos</h1>
        <Boton variante="secundario" icono={<Plus className="size-4" />} onClick={() => setEditTarjeta(null)}>
          Tarjeta
        </Boton>
        <Boton icono={<Plus className="size-4" />} disabled={!lista.length} onClick={() => setEditGasto(null)}>
          Gasto
        </Boton>
      </header>
      {(tarjetas.error || gastos.error) && <MensajeError error={tarjetas.error ?? gastos.error} />}

      <AlertaTarjetas />
      <AvisoDatosSensibles titulo="Solo alias, nunca datos de la tarjeta" />
      {guardada && (
        <div role="status" className="flex items-start gap-2.5 rounded-xl bg-pago-tinte px-3 py-2.5 text-sm text-pago-texto">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <strong className="font-semibold">Tarjeta guardada.</strong> Recuerda: Krono nunca te pedirá el número completo, el CVV, el NIP ni la
            fecha de vencimiento. Si alguien te los pide en nombre de Krono, no los compartas.
          </p>
        </div>
      )}

      {!lista.length ? (
        <Panel>
          <EstadoVacio
            icono={<CreditCard className="size-8" />}
            titulo="Agrega tu primera tarjeta"
            descripcion="Con su día de corte y de pago, Krono marca cada mes en el calendario el corte con el total acumulado."
            accion={<Boton onClick={() => setEditTarjeta(null)}>Agregar tarjeta</Boton>}
          />
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <ul className="flex flex-col gap-2">
            {lista.map((t) => {
              const p = periodoQueContiene(t, hoy)
              const total = totalDe(gastosDelPeriodo(gastos.data ?? [], t.id, p))
              const faltan = diasEntre(hoy, p.corte)
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => elegir(t)}
                    aria-current={seleccionada?.id === t.id}
                    className={cn(
                      'w-full rounded-2xl border p-4 text-left transition-colors',
                      seleccionada?.id === t.id ? 'border-acento bg-seleccion' : 'border-borde bg-panel hover:bg-hover',
                      !t.activa && 'opacity-60',
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium">{t.nombre}</span>
                      <span className="tabular font-semibold">{formatoMoneda(total)}</span>
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      <Insignia tono="corte">Corte {formatoDiaMes(p.corte)}{faltan >= 0 && ` · ${faltan === 0 ? 'hoy' : `en ${faltan} d`}`}</Insignia>
                      <Insignia tono="pago">Pago {formatoDiaMes(p.pago)}</Insignia>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>

          {seleccionada && periodo && (
            <Panel>
              <header className="mb-4 flex flex-wrap items-center gap-2">
                <div className="mr-auto">
                  <h2 className="font-display text-lg font-semibold">{seleccionada.nombre}</h2>
                  <p className="text-sm text-texto-2">
                    Periodo del {formatoDiaMes(periodo.inicio)} al {formatoDiaMes(periodo.corte)} · paga antes del {formatoDiaMes(periodo.pago)}
                  </p>
                </div>
                <BotonIcono etiqueta="Periodo anterior" onClick={() => setDesplazamiento((d) => d - 1)}>
                  <ChevronLeft className="size-5" />
                </BotonIcono>
                <BotonIcono etiqueta="Periodo siguiente" onClick={() => setDesplazamiento((d) => d + 1)}>
                  <ChevronRight className="size-5" />
                </BotonIcono>
                <BotonIcono etiqueta="Compartir sus cortes y pagos" onClick={() => setCompartiendo(true)}>
                  <Share2 className="size-4" />
                </BotonIcono>
                <BotonIcono etiqueta="Editar tarjeta" onClick={() => setEditTarjeta(seleccionada)}>
                  <Pencil className="size-4" />
                </BotonIcono>
              </header>

              <p className="mb-4 font-display text-3xl font-semibold tabular">{formatoMoneda(totalDe(delPeriodo))}</p>

              {delPeriodo.length ? (
                <ul className="-mx-2 divide-y divide-borde">
                  {delPeriodo.map((g) => (
                    <li key={g.id}>
                      <button type="button" onClick={() => setEditGasto(g)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-hover">
                        <span className="w-14 shrink-0 text-xs text-texto-2">{formatoDiaMes(g.fecha)}</span>
                        <span className="min-w-0 flex-1 truncate text-sm">{g.concepto}</span>
                        <span className={cn('tabular text-sm font-medium', g.monto < 0 && 'text-pago-texto')}>{formatoMoneda(g.monto)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <EstadoVacio titulo="Sin gastos en este periodo" />
              )}
            </Panel>
          )}
        </div>
      )}

      {seleccionada && (
        <CompartirDialogo
          abierto={compartiendo}
          onCerrar={() => setCompartiendo(false)}
          tipo="tarjeta"
          recursoId={seleccionada.id}
          nombre={seleccionada.nombre}
        />
      )}
      <TarjetaDialogo
        abierto={editTarjeta !== undefined}
        tarjeta={editTarjeta}
        onCerrar={() => setEditTarjeta(undefined)}
        onGuardada={() => setGuardada(true)}
      />
      <GastoDialogo abierto={editGasto !== undefined} gasto={editGasto} tarjetas={lista} tarjetaId={seleccionada?.id} onCerrar={() => setEditGasto(undefined)} />
    </div>
  )
}
