import { useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { Boton, Casilla, Dialogo } from '@/components/ui'

const LLAVE = 'krono-ocultar-alerta-tarjetas'

function debeMostrarse(): boolean {
  try {
    return localStorage.getItem(LLAVE) !== '1'
  } catch {
    return true
  }
}

/** Alerta que aparece al abrir Tarjetas, hasta que el usuario pida no verla más. */
export function AlertaTarjetas() {
  const [abierta, setAbierta] = useState(debeMostrarse)
  const [noMostrar, setNoMostrar] = useState(false)

  function cerrar() {
    if (noMostrar) {
      try {
        localStorage.setItem(LLAVE, '1')
      } catch {
        // Sin almacenamiento, la alerta volverá a salir la próxima vez
      }
    }
    setAbierta(false)
  }

  return (
    <Dialogo abierto={abierta} onCerrar={cerrar} titulo="Antes de registrar tus tarjetas" pie={<Boton onClick={cerrar}>Entendido</Boton>}>
      <div className="flex flex-col gap-4 text-sm">
        <div className="flex items-start gap-3">
          <ShieldAlert className="size-8 shrink-0 text-corte" aria-hidden />
          <p>
            Krono solo necesita saber <strong>cuándo es el corte y cuándo pagar</strong> para avisarte. Nunca te pedirá los datos de tu
            tarjeta.
          </p>
        </div>
        <div>
          <p className="mb-1.5 font-medium">No escribas en ningún campo:</p>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-texto-2">
            <li>El número completo de la tarjeta o de la cuenta</li>
            <li>El CVV o código de seguridad</li>
            <li>El NIP, PIN o contraseñas</li>
            <li>La fecha de vencimiento</li>
          </ul>
        </div>
        <p className="text-texto-2">
          Usa un alias para reconocerla, como <strong className="text-texto">BBVA Azul</strong> o{' '}
          <strong className="text-texto">Visa terminación 1234</strong>.
        </p>
        <Casilla etiqueta="No volver a mostrar este aviso" checked={noMostrar} onChange={(e) => setNoMostrar(e.target.checked)} />
      </div>
    </Dialogo>
  )
}
