import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { Boton, CampoArea, CampoTexto, Casilla, Dialogo, MensajeError, Segmentado } from '@/components/ui'
import type { Tarjeta } from '@/types/database'
import { useEliminarTarjeta, useGuardarTarjeta } from './api'
import { AvisoDatosSensibles } from './AvisoDatosSensibles'
import { detectarDatosSensibles } from './datosSensibles'

type ModoPago = 'gracia' | 'fijo'

interface Props {
  abierto: boolean
  onCerrar: () => void
  tarjeta?: Tarjeta | null
  /** Se llama después de guardar con éxito */
  onGuardada?: () => void
}

export function TarjetaDialogo(props: Props) {
  return props.abierto ? <Formulario key={props.tarjeta?.id ?? 'nueva'} {...props} /> : null
}

function Formulario({ abierto, onCerrar, tarjeta, onGuardada }: Props) {
  const [nombre, setNombre] = useState(tarjeta?.nombre ?? '')
  const [diaCorte, setDiaCorte] = useState(String(tarjeta?.dia_corte ?? ''))
  const [modo, setModo] = useState<ModoPago>(tarjeta?.dia_limite_pago != null ? 'fijo' : 'gracia')
  const [gracia, setGracia] = useState(String(tarjeta?.dias_gracia ?? 20))
  const [diaPago, setDiaPago] = useState(String(tarjeta?.dia_limite_pago ?? ''))
  const [activa, setActiva] = useState(tarjeta?.activa ?? true)
  const [notas, setNotas] = useState(tarjeta?.notas ?? '')
  const guardar = useGuardarTarjeta()
  const eliminar = useEliminarTarjeta()
  const [intentoGuardar, setIntentoGuardar] = useState(false)

  const problemaNombre = detectarDatosSensibles(nombre)
  const problemaNotas = detectarDatosSensibles(notas)
  // Se avisa mientras escribe, pero el bloqueo se explica al pulsar Guardar
  const bloqueado = !!(problemaNombre || problemaNotas)

  function enviar(e: FormEvent) {
    e.preventDefault()
    setIntentoGuardar(true)
    if (bloqueado) return
    guardar.mutate(
      {
        id: tarjeta?.id,
        datos: {
          nombre: nombre.trim(),
          dia_corte: Number(diaCorte),
          // El esquema exige exactamente una de las dos reglas
          dias_gracia: modo === 'gracia' ? Number(gracia) : null,
          dia_limite_pago: modo === 'fijo' ? Number(diaPago) : null,
          activa,
          notas: notas.trim() || null,
        },
      },
      {
        onSuccess: () => {
          onGuardada?.()
          onCerrar()
        },
      },
    )
  }

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={tarjeta ? 'Editar tarjeta' : 'Nueva tarjeta'}
      pie={
        <>
          {tarjeta && (
            <Boton
              variante="peligro"
              className="mr-auto"
              icono={<Trash2 className="size-4" />}
              onClick={() => confirm(`¿Eliminar "${tarjeta.nombre}" y todos sus gastos?`) && eliminar.mutate(tarjeta.id, { onSuccess: onCerrar })}
            >
              Eliminar
            </Boton>
          )}
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" form="form-tarjeta" disabled={guardar.isPending}>
            Guardar
          </Boton>
        </>
      }
    >
      <form id="form-tarjeta" onSubmit={enviar} className="flex flex-col gap-4">
        <AvisoDatosSensibles />
        <CampoTexto
          etiqueta="Banco o tarjeta"
          required
          maxLength={100}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          autoFocus
          autoComplete="off"
          placeholder="Ej. BBVA Azul o Visa terminación 1234"
          ayuda="Solo un nombre para reconocerla. Nunca el número completo, el CVV, el NIP ni la fecha de vencimiento."
          error={problemaNombre}
        />
        <CampoTexto
          etiqueta="Día de corte"
          type="number"
          min={1}
          max={31}
          required
          value={diaCorte}
          onChange={(e) => setDiaCorte(e.target.value)}
          ayuda="29, 30 o 31 se ajustan al último día en los meses más cortos."
        />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Fecha límite de pago</span>
          <Segmentado
            etiqueta="Cómo se calcula el pago"
            valor={modo}
            onCambio={setModo}
            opciones={[
              { valor: 'gracia', etiqueta: 'Días después del corte' },
              { valor: 'fijo', etiqueta: 'Día fijo del mes' },
            ]}
          />
          {modo === 'gracia' ? (
            <CampoTexto etiqueta="Días de gracia" type="number" min={1} max={60} required value={gracia} onChange={(e) => setGracia(e.target.value)} />
          ) : (
            <CampoTexto
              etiqueta="Día de pago"
              type="number"
              min={1}
              max={31}
              required
              value={diaPago}
              onChange={(e) => setDiaPago(e.target.value)}
              ayuda="Si es menor o igual al día de corte, cae en el mes siguiente."
            />
          )}
        </div>
        <Casilla etiqueta="Mostrar sus cortes y pagos en el calendario" checked={activa} onChange={(e) => setActiva(e.target.checked)} />
        <CampoArea
          etiqueta="Notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          ayuda="Tampoco escribas aquí datos de la tarjeta."
          error={problemaNotas}
        />
        {intentoGuardar && bloqueado && (
          <div role="alert" className="rounded-xl border border-tarea bg-tarea-tinte px-3 py-2.5 text-sm text-tarea-texto">
            <strong className="font-semibold">No se guardó la tarjeta.</strong> Quita los datos sensibles marcados en rojo y vuelve a intentarlo.
          </div>
        )}
        {(guardar.error || eliminar.error) && <MensajeError error={guardar.error ?? eliminar.error} />}
      </form>
    </Dialogo>
  )
}
