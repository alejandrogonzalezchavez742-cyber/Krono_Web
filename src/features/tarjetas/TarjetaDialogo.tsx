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
  /** Tipo con el que se crea una nueva (el de la página desde donde se abre) */
  tipoNuevo?: Tarjeta['tipo']
  /** Se llama después de guardar con éxito */
  onGuardada?: (tarjeta: Tarjeta) => void
}

export function TarjetaDialogo(props: Props) {
  return props.abierto ? <Formulario key={props.tarjeta?.id ?? 'nueva'} {...props} /> : null
}

function Formulario({ abierto, onCerrar, tarjeta, tipoNuevo = 'tarjeta', onGuardada }: Props) {
  const [tipo, setTipo] = useState<Tarjeta['tipo']>(tarjeta?.tipo ?? tipoNuevo)
  const persona = tipo === 'persona'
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
          tipo,
          // Una persona solo tiene día de pago: se guarda como su "corte" y el pago cae ese día
          dia_corte: Number(diaCorte),
          // El esquema exige exactamente una de las dos reglas en una tarjeta, y ninguna en una persona
          dias_gracia: !persona && modo === 'gracia' ? Number(gracia) : null,
          dia_limite_pago: !persona && modo === 'fijo' ? Number(diaPago) : null,
          activa,
          notas: notas.trim() || null,
        },
      },
      {
        onSuccess: (guardada) => {
          if (guardada) onGuardada?.(guardada)
          onCerrar()
        },
      },
    )
  }

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={tarjeta ? (persona ? 'Editar persona' : 'Editar tarjeta') : persona ? 'Nueva persona' : 'Nueva tarjeta'}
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
        <Segmentado
          etiqueta="A quién le pagas"
          valor={tipo}
          onCambio={setTipo}
          opciones={[
            { valor: 'tarjeta', etiqueta: 'Tarjeta de crédito' },
            { valor: 'persona', etiqueta: 'Persona a la que le debo' },
          ]}
        />
        {!persona && <AvisoDatosSensibles />}
        <CampoTexto
          etiqueta={persona ? 'Nombre' : 'Banco o tarjeta'}
          required
          maxLength={100}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          autoFocus
          autoComplete="off"
          placeholder={persona ? 'Ej. Aldo' : 'Ej. BBVA Azul o Visa terminación 1234'}
          ayuda={
            persona
              ? 'Alguien que te prestó dinero o su tarjeta.'
              : 'Solo un nombre para reconocerla. Nunca el número completo, el CVV, el NIP ni la fecha de vencimiento.'
          }
          error={problemaNombre}
        />
        {persona ? (
          <CampoTexto
            etiqueta="Día de pago"
            type="number"
            min={1}
            max={31}
            required
            value={diaCorte}
            onChange={(e) => setDiaCorte(e.target.value)}
            ayuda="El día de cada mes en que le pagas. Ese día le pagas lo que compraste desde el pago anterior y la mensualidad de lo que va a meses. 29, 30 o 31 se ajustan al último día en los meses más cortos."
          />
        ) : (
          <>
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
          </>
        )}
        <Casilla etiqueta={persona ? 'Mostrar sus pagos en el calendario' : 'Mostrar sus cortes y pagos en el calendario'} checked={activa} onChange={(e) => setActiva(e.target.checked)} />
        <CampoArea
          etiqueta="Notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          ayuda={persona ? undefined : 'Tampoco escribas aquí datos de la tarjeta.'}
          error={problemaNotas}
        />
        {intentoGuardar && bloqueado && (
          <div role="alert" className="rounded-xl border border-tarea bg-tarea-tinte px-3 py-2.5 text-sm text-tarea-texto">
            <strong className="font-semibold">No se guardó{persona ? '' : ' la tarjeta'}.</strong> Quita los datos sensibles marcados en rojo y vuelve a intentarlo.
          </div>
        )}
        {(guardar.error || eliminar.error) && <MensajeError error={guardar.error ?? eliminar.error} />}
      </form>
    </Dialogo>
  )
}
