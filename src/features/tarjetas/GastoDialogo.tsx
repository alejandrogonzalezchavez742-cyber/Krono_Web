import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Boton, CampoTexto, CampoSelector, Casilla, Dialogo, MensajeError } from '@/components/ui'
import { hoyISO } from '@/lib/fechas'
import type { Gasto, Tarjeta } from '@/types/database'
import { useEliminarGasto, useGuardarGasto } from './api'

interface Props {
  abierto: boolean
  onCerrar: () => void
  tarjetas: Tarjeta[]
  tarjetaId?: string
  gasto?: Gasto | null
}

export function GastoDialogo(props: Props) {
  return props.abierto ? <Formulario key={props.gasto?.id ?? 'nuevo'} {...props} /> : null
}

function Formulario({ abierto, onCerrar, tarjetas, tarjetaId, gasto }: Props) {
  const [tarjeta, setTarjeta] = useState(gasto?.tarjeta_id ?? tarjetaId ?? tarjetas[0]?.id ?? '')
  const [concepto, setConcepto] = useState(gasto?.concepto ?? '')
  const [monto, setMonto] = useState(gasto ? String(Math.abs(gasto.monto)) : '')
  const [devolucion, setDevolucion] = useState(gasto ? gasto.monto < 0 : false)
  const [fecha, setFecha] = useState(gasto?.fecha ?? hoyISO())
  const guardar = useGuardarGasto()
  const eliminar = useEliminarGasto()

  function enviar(e: FormEvent) {
    e.preventDefault()
    const n = Math.abs(Number(monto))
    if (!n || !tarjeta || !concepto.trim()) return
    guardar.mutate(
      { id: gasto?.id, datos: { tarjeta_id: tarjeta, concepto: concepto.trim(), monto: devolucion ? -n : n, fecha } },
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
            <Boton variante="peligro" className="mr-auto" icono={<Trash2 className="size-4" />} onClick={() => eliminar.mutate(gasto.id, { onSuccess: onCerrar })}>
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
        <CampoSelector etiqueta="Tarjeta" value={tarjeta} onChange={(e) => setTarjeta(e.target.value)} required>
          {tarjetas.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombre}
            </option>
          ))}
        </CampoSelector>
        <CampoTexto etiqueta="Concepto" required maxLength={150} value={concepto} onChange={(e) => setConcepto(e.target.value)} autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <CampoTexto etiqueta="Monto" type="number" inputMode="decimal" min={0.01} step={0.01} required value={monto} onChange={(e) => setMonto(e.target.value)} />
          <CampoTexto etiqueta="Fecha" type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        <Casilla etiqueta="Es una devolución o bonificación (resta del total)" checked={devolucion} onChange={(e) => setDevolucion(e.target.checked)} />
        {(guardar.error || eliminar.error) && <MensajeError error={guardar.error ?? eliminar.error} />}
      </form>
    </Dialogo>
  )
}
