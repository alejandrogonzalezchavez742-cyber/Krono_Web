import { useMemo, useState } from 'react'
import { Cake, Check, Copy, Phone, Plus, Search } from 'lucide-react'
import { Boton, BotonIcono, Cargando, EstadoVacio, MensajeError, Panel, Segmentado } from '@/components/ui'
import { cn } from '@/lib/cn'
import { normalizar } from '@/lib/formato'
import type { CategoriaContacto, Contacto } from '@/types/database'
import { useCumpleanos } from '@/features/cumpleanos/api'
import { CumpleanosDialogo } from '@/features/cumpleanos/CumpleanosDialogo'
import { useContactos } from './api'
import { CATEGORIAS_CONTACTO } from './categorias'
import { ContactoDialogo } from './ContactoDialogo'

type Filtro = CategoriaContacto | 'todos'

export function DirectorioPage() {
  const { data, isPending, error } = useContactos()
  const { data: cumpleanos } = useCumpleanos()
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [busqueda, setBusqueda] = useState('')
  const [editando, setEditando] = useState<Contacto | null | undefined>(undefined)
  const [cumpleDe, setCumpleDe] = useState<Contacto | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)

  const conCumple = useMemo(() => new Set((cumpleanos ?? []).map((c) => c.contacto_id).filter(Boolean)), [cumpleanos])

  const visibles = useMemo(() => {
    const q = normalizar(busqueda.trim())
    return (data ?? []).filter(
      (c) => (filtro === 'todos' || c.categoria === filtro) && (!q || normalizar(`${c.nombre} ${c.telefono} ${c.notas ?? ''}`).includes(q)),
    )
  }, [data, filtro, busqueda])

  async function copiar(c: Contacto) {
    await navigator.clipboard.writeText(c.telefono)
    setCopiado(c.id)
    window.setTimeout(() => setCopiado((x) => (x === c.id ? null : x)), 1500)
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-display text-xl font-semibold">Directorio</h1>
        <label className="relative">
          <span className="sr-only">Buscar por nombre, teléfono o nota</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-3" aria-hidden />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar…"
            className="h-9 w-56 rounded-lg border border-borde bg-superficie pr-3 pl-9 text-sm focus:border-acento focus:outline-none"
          />
        </label>
        <Boton icono={<Plus className="size-4" />} onClick={() => setEditando(null)}>
          Contacto
        </Boton>
      </header>

      <Segmentado
        etiqueta="Categoría"
        valor={filtro}
        onCambio={setFiltro}
        opciones={[{ valor: 'todos' as Filtro, etiqueta: 'Todos' }, ...CATEGORIAS_CONTACTO.map((c) => ({ valor: c.valor as Filtro, etiqueta: c.etiqueta }))]}
      />

      {error && <MensajeError error={error} />}
      <Panel className="p-2 sm:p-2">
        {isPending ? (
          <Cargando />
        ) : visibles.length ? (
          <ul className="divide-y divide-borde">
            {visibles.map((c) => {
              const cat = CATEGORIAS_CONTACTO.find((x) => x.valor === c.categoria)!
              const iniciales = c.nombre.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')
              return (
                <li key={c.id} className="flex items-center gap-3 px-2 py-2.5">
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold text-sobre-cat', cat.avatar)} aria-hidden>
                    {iniciales}
                  </span>
                  <button type="button" onClick={() => setEditando(c)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-medium">{c.nombre}</span>
                    <span className="block truncate text-xs text-texto-2">
                      <span className="tabular">{c.telefono}</span> · {cat.etiqueta}
                      {c.notas && ` · ${c.notas}`}
                    </span>
                  </button>
                  {!conCumple.has(c.id) && (
                    <BotonIcono etiqueta={`Agregar el cumpleaños de ${c.nombre}`} onClick={() => setCumpleDe(c)}>
                      <Cake className="size-4" />
                    </BotonIcono>
                  )}
                  <BotonIcono etiqueta={`Llamar a ${c.nombre}`} onClick={() => (window.location.href = `tel:${c.telefono.replace(/\s/g, '')}`)}>
                    <Phone className="size-4" />
                  </BotonIcono>
                  <Boton variante={copiado === c.id ? 'primario' : 'secundario'} tamano="sm" onClick={() => void copiar(c)} icono={copiado === c.id ? <Check className="size-4" /> : <Copy className="size-4" />}>
                    {copiado === c.id ? 'Copiado' : 'Copiar'}
                  </Boton>
                </li>
              )
            })}
          </ul>
        ) : (
          <EstadoVacio titulo={busqueda ? 'Nadie coincide con la búsqueda' : 'Sin contactos en esta categoría'} />
        )}
      </Panel>

      <ContactoDialogo abierto={editando !== undefined} contacto={editando} onCerrar={() => setEditando(undefined)} />
      <CumpleanosDialogo abierto={!!cumpleDe} contactoInicial={cumpleDe} onCerrar={() => setCumpleDe(null)} />
    </div>
  )
}
