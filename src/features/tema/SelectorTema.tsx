import { Monitor, Moon, Sun } from 'lucide-react'
import { BotonIcono } from '@/components/ui'
import { useTema, type PreferenciaTema } from './TemaProvider'

const siguiente: Record<PreferenciaTema, PreferenciaTema> = { claro: 'oscuro', oscuro: 'sistema', sistema: 'claro' }
const nombres: Record<PreferenciaTema, string> = { claro: 'claro', oscuro: 'oscuro', sistema: 'del sistema' }

/** Un clic rota: claro → oscuro → sistema. */
export function SelectorTema() {
  const { preferencia, setPreferencia } = useTema()
  const Icono = preferencia === 'claro' ? Sun : preferencia === 'oscuro' ? Moon : Monitor
  return (
    <BotonIcono
      etiqueta={`Tema ${nombres[preferencia]}. Cambiar a ${nombres[siguiente[preferencia]]}`}
      onClick={() => setPreferencia(siguiente[preferencia])}
    >
      <Icono className="size-[18px]" />
    </BotonIcono>
  )
}
