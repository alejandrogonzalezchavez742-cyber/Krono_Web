import { Pause, Play } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'
import { formatoReloj } from '@/lib/formato'
import { NOMBRE_MODO, useEnfoque } from './EnfoqueProvider'

/** Temporizador compacto en la barra superior: el enfoque sigue mientras navegas. */
export function MiniTemporizador() {
  const { estado, restantes, iniciar, pausar } = useEnfoque()
  if (estado.inicioEn == null) return null
  return (
    <div className={cn('flex items-center gap-1 rounded-full border border-borde bg-superficie py-0.5 pr-3 pl-1 text-sm', estado.corriendo && 'border-acento')}>
      <button
        type="button"
        onClick={estado.corriendo ? pausar : iniciar}
        aria-label={estado.corriendo ? 'Pausar' : 'Continuar'}
        className="grid size-7 place-items-center rounded-full text-acento-texto hover:bg-hover"
      >
        {estado.corriendo ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <Link to="/enfoque" className="tabular font-medium hover:underline" title={NOMBRE_MODO[estado.modo]}>
        {formatoReloj(restantes)}
      </Link>
    </div>
  )
}
