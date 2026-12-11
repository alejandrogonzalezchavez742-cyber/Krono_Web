import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Boton, CampoTexto, CampoSelector, Casilla, Dialogo, MensajeError, Segmentado } from '@/components/ui'
import { hoyISO } from '@/lib/fechas'
import { formatoDiaMes, formatoMoneda } from '@/lib/formato'
import type { Gasto, Tarjeta } from '@/types/database'
import { MAX_MESES, useEliminarGasto, useGuardarGasto } from './api'
import { cargosDe } from './periodos'

type FormaPago = 'contado' | 'sin_intereses' | 'con_intereses'

/** Plazos comunes; se puede escribir cualquier otro hasta MAX_MESES. */
const PLAZOS = [3, 6, 9, 12, 18, 24]

interface Props {
  abierto: boolean
  onCerrar: () => void
  tarjetas: Tarjeta[]
  tarjetaId?: string
  gasto?: Gasto | null
  /** En el apartado de personas, el selector dice "Persona" */
  modo?: Tarjeta['tipo']
}

export function GastoDialogo(props: Props) {
  return props.abierto ? <Formulario key={props.gasto?.id ?? 'nuevo'} {...props} /> : null
}

function formaDe(g?: Gasto | null): FormaPago {
  if (!g || g.meses <= 1) return 'contado'
  return g.con_intereses ? 'con_intereses' : 'sin_intereses'
}

function Formulario({ abierto, onCerrar, tarjetas, tarjetaId, gasto, modo = 'tarjeta' }: Props) {
  const [tarjeta, setTarjeta] = useState(gasto?.tarjeta_id ?? tarjetaId ?? tarjetas[0]?.id ?? '')
  const [concepto, setConcepto] = useState(gasto?.concepto ?? '')
  const [monto, setMonto] = useState(gasto ? String(Math.abs(gasto.monto)) : '')
  const [devolucion, setDevolucion] = useState(gasto ? gasto.monto < 0 : false)
  const [fecha, setFecha] = useState(gasto?.fecha ?? hoyISO())
  const [forma, setForma] = useState<FormaPago>(formaDe(gasto))
  const [meses, setMeses] = useState(String(gasto && gasto.meses > 1 ? gasto.meses : 12))
  const [total, setTotal] = useState(gasto?.monto_total != null ? String(gasto.monto_total) : '')
  const guardar = useGuardarGasto()
  const eliminar = useEliminarGasto()

  const aMeses = forma !== 'contado'
  const conIntereses = forma === 'con_intereses'
  const n = Math.abs(Number(monto))
  const plazo = Math.trunc(Number(meses))
  const totalConIntereses = Number(total)
  const plazoValido = plazo >= 2 && plazo <= MAX_MESES
  // Vista previa de las mensualidades, con la misma regla que el calendario y la base de datos
  const cargos =
    aMeses && n > 0 && plazoValido && (!conIntereses || totalConIntereses > 0)
      ? cargosDe({ tarjeta_id: tarjeta, fecha, monto: n, meses: plazo, monto_total: conIntereses ? totalConIntereses : null })
      : null
  const intereses = conIntereses && totalConIntereses > 0 && n > 0 ? totalConIntereses - n : null

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!n || !tarjeta || !concepto.trim()) return
    if (aMeses && !cargos) return
    guardar.mutate(
      {
        id: gasto?.id,
        datos: {
          tarjeta_id: tarjeta,
          concepto: concepto.trim(),
          // Una compra a meses no puede ser devolución
          monto: devolucion && !aMeses ? -n : n,
          fecha,
          meses: aMeses ? plazo : 1,
          con_intereses: conIntereses,
          monto_total: conIntereses ? totalConIntereses : null,
        },
      },
      { onSuccess: onCerrar },
    )
  }

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={gasto ? 'Editar gasto' : 'Nuevo gasto'}
      pie={
        <>
          {gasto && (
            <Boton
              variante="peligro"
              className="mr-auto"
              icono={<Trash2 className="size-4" />}
              onClick={() =>
                (gasto.meses <= 1 || confirm(`¿Eliminar "${gasto.concepto}" y sus ${gasto.meses} mensualidades?`)) &&
                eliminar.mutate(gasto.id, { onSuccess: onCerrar })
              }
            >
              Eliminar
            </Boton>
          )}
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="form-gasto" disabled={guardar.isPending}>
            Guardar
          </Boton>
        </>
      }
    >
      <form id="form-gasto" onSubmit={enviar} className="flex flex-col gap-4">
        <CampoSelector etiqueta={modo === 'persona' ? 'Persona' : 'Tarjeta'} value={tarjeta} onChange={(e) => setTarjeta(e.target.value)} required>
          {tarjetas.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </CampoSelector>
        <CampoTexto etiqueta="Concepto" required maxLength={150} value={concepto} onChange={(e) => setConcepto(e.target.value)} autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <CampoTexto
            etiqueta={aMeses ? 'Precio de contado' : 'Monto'}
            type="number"
            inputMode="decimal"
            min={0.01}
            step={0.01}
            required
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
          />
          <CampoTexto etiqueta="Fecha de compra" type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Forma de pago</span>
          <Segmentado
            etiqueta="Forma de pago"
            valor={forma}
            onCambio={setForma}
            opciones={[
              { valor: 'contado', etiqueta: 'De contado' },
              { valor: 'sin_intereses', etiqueta: 'Meses sin intereses' },
              { valor: 'con_intereses', etiqueta: 'Meses con intereses' },
            ]}
          />
        </div>

        {aMeses ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <CampoTexto
                etiqueta="Meses"
                type="number"
                inputMode="numeric"
                min={2}
                max={MAX_MESES}
                step={1}
                required
                list="plazos-meses"
                value={meses}
                onChange={(e) => setMeses(e.target.value)}
              />
              {conIntereses && (
                <CampoTexto
                  etiqueta="Total a pagar con intereses"
                  type="number"
                  inputMode="decimal"
                  min={0.01}
                  step={0.01}
                  required
                  value={total}
                  onChange={(e) => setTotal(e.target.value)}
                  ayuda="Lo que dice tu estado de cuenta o el banco al final del plazo."
                />
              )}
            </div>
            <datalist id="plazos-meses">
              {PLAZOS.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
            {cargos && (
              <p className="rounded-xl bg-panel px-3 py-2.5 text-sm">
                <strong className="font-semibold tabular">
                  {cargos.length} mensualidades de {formatoMoneda(cargos[0]!.monto)}
                </strong>
                , del {formatoDiaMes(cargos[0]!.fecha)} {cargos[0]!.fecha.slice(0, 4)} al {formatoDiaMes(cargos.at(-1)!.fecha)} {cargos.at(-1)!.fecha.slice(0, 4)}.
                {intereses != null && intereses > 0 && <> Pagas {formatoMoneda(intereses)} de intereses.</>}
                {intereses != null && intereses < 0 && (
                  <span className="text-tarea-texto"> El total con intereses es menor que el precio de contado: revísalo.</span>
                )}
              </p>
            )}
          </>
        ) : (
          <Casilla etiqueta="Es una devolución o bonificación (resta del total)" checked={devolucion} onChange={(e) => setDevolucion(e.target.checked)} />
        )}
        {(guardar.error || eliminar.error) && <MensajeError error={guardar.error ?? eliminar.error} />}
      </form>
    </Dialogo>
  )
}
