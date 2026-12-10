import { RotateCcw, Trash2 } from 'lucide-react'
import { Boton, BotonIcono, Cargando, Dialogo, EstadoVacio, MensajeError } from '@/components/ui'
import { DIAS_PAPELERA, diasRestantes, useBorrarDefinitivo, usePapelera, useRestaurarTablero } from './api'

const fecha = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })

interface Props {
  abierto: boolean
  onCerrar: () => void
  /** Al restaurar, se abre ese tablero */
  onRestaurado: (id: string) => void
}

/** Tableros eliminados: se pueden restaurar durante 15 días; luego se borran solos. */
export function Papelera({ abierto, onCerrar, onRestaurado }: Props) {
  const { data: tableros, isPending, error } = usePapelera()
  const restaurar = useRestaurarTablero()
  const borrar = useBorrarDefinitivo()

  return (
    <Dialogo
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Papelera"
      pie={
        <Boton variante="secundario" onClick={onCerrar}>
          Cerrar
        </Boton>
      }
    >
      <p className="mb-4 text-sm text-texto-2">
        Los tableros eliminados se guardan aquí {DIAS_PAPELERA} días, con sus tareas. Después se borran para siempre.
      </p>
      {error && <MensajeError error={error} />}
      {(restaurar.error || borrar.error) && <MensajeError error={restaurar.error ?? borrar.error} />}
      {isPending ? (
        <Cargando />
      ) : tableros?.length ? (
        <ul className="flex flex-col gap-2">
          {tableros.map((t) => {
            const dias = diasRestantes(t.eliminado_en!)
            return (
              <li key={t.id} className="flex items-center gap-3 rounded-xl border border-borde bg-superficie px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{t.nombre}</p>
                  <p className="text-xs text-texto-2">
                    Eliminado el {fecha.format(new Date(t.eliminado_en!))} ·{' '}
                    <span className={dias <= 2 ? 'font-medium text-tarea-texto' : undefined}>
                      {dias === 0 ? 'se borra hoy' : `se borra en ${dias} ${dias === 1 ? 'día' : 'días'}`}
                    </span>
                  </p>
                </div>
                <Boton
                  variante="secundario"
                  tamano="sm"
                  icono={<RotateCcw className="size-4" />}
                  disabled={restaurar.isPending}
                  onClick={() => restaurar.mutate(t.id, { onSuccess: () => onRestaurado(t.id) })}
                >
                  Restaurar
                </Boton>
                <BotonIcono
                  etiqueta={`Borrar para siempre "${t.nombre}"`}
                  className="hover:text-tarea-texto"
                  disabled={borrar.isPending}
                  onClick={() =>
                    confirm(`¿Borrar para siempre "${t.nombre}" con todas sus tareas e historial? No se puede deshacer.`) && borrar.mutate(t.id)
                  }
                >
                  <Trash2 className="size-4" />
                </BotonIcono>
              </li>
            )
          })}
        </ul>
      ) : (
        <EstadoVacio titulo="La papelera está vacía" />
      )}
    </Dialogo>
  )
}
