import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Cake, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Boton, BotonIcono, Cargando, EstadoVacio, Globo, MensajeError, Panel, Segmentado, type AlineacionGlobo } from '@/components/ui'
import { cn } from '@/lib/cn'
import { anioMes, diasDeCuadricula, hoyISO, normalizarMes, sumarDias, ajustarDia } from '@/lib/fechas'
import { formatoDiaMes, formatoFechaLarga, formatoMesAnio } from '@/lib/formato'
import type { FechaISO } from '@/types/database'
import { useEnfoquePorEvento } from '@/features/eventos/api'
import { OcurrenciaFila } from '@/features/eventos/OcurrenciaFila'
import { CATEGORIAS, ORDEN_CATEGORIAS, type Categoria } from './categorias'
import { DetalleOcurrencia, textoOcurrencia } from './DetalleOcurrencia'
import { MarcaCategoria } from './MarcaCategoria'
import type { Ocurrencia } from './ocurrencias'
import { useEditorOcurrencias } from './useEditorOcurrencias'
import { useOcurrencias } from './useOcurrencias'

type Filtro = 'todo' | 'prioritaria' | 'junta' | 'tarea' | 'cumpleanos' | 'tarjetas'

const FILTROS: { valor: Filtro; etiqueta: string }[] = [
  { valor: 'todo', etiqueta: 'Todo' },
  { valor: 'prioritaria', etiqueta: 'Prioritarias' },
  { valor: 'junta', etiqueta: 'Juntas' },
  { valor: 'tarea', etiqueta: 'Tareas' },
  { valor: 'cumpleanos', etiqueta: 'Cumpleaños' },
  { valor: 'tarjetas', etiqueta: 'Cortes y pagos' },
]

function pasaFiltro(o: Ocurrencia, f: Filtro): boolean {
  switch (f) {
    case 'todo':
      return true
    case 'tarea':
      return o.categoria === 'tarea' || o.categoria === 'prioritaria'
    case 'tarjetas':
      return o.categoria === 'corte' || o.categoria === 'pago'
    default:
      return o.categoria === f
  }
}

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MARCAS_POR_CELDA = 3

/** En las columnas de las orillas el globo se alinea hacia dentro para no salirse de la pantalla. */
function alineacionDeColumna(indice: number): AlineacionGlobo {
  const columna = indice % 7
  return columna < 2 ? 'inicio' : columna > 4 ? 'fin' : 'centro'
}
const DIAS_PROXIMOS = 15

export function CalendarioPage() {
  const hoy = hoyISO()
  const [seleccion, setSeleccion] = useState<FechaISO>(hoy)
  const [filtro, setFiltro] = useState<Filtro>('todo')
  const { anio, mes } = anioMes(seleccion)
  const dias = useMemo(() => diasDeCuadricula(anio, mes), [anio, mes])

  // Un solo rango cubre la cuadrícula y los próximos 15 días
  const manana = sumarDias(hoy, 1)
  const finProximos = sumarDias(hoy, DIAS_PROXIMOS)
  const desde = dias[0]! < manana ? dias[0]! : manana
  const hasta = dias[41]! > finProximos ? dias[41]! : finProximos
  const { mapa, cargando, error } = useOcurrencias(desde, hasta)
  const { data: enfoque } = useEnfoquePorEvento()
  const editor = useEditorOcurrencias()
  const cuadricula = useRef<HTMLDivElement>(null)

  // Foco itinerante: si el foco está en la cuadrícula, sigue al día elegido,
  // así el lector de pantalla anuncia cada día al moverse con las flechas
  useEffect(() => {
    const raiz = cuadricula.current
    if (!raiz?.contains(document.activeElement)) return
    raiz.querySelector<HTMLElement>(`[data-fecha="${seleccion}"]`)?.focus()
  }, [seleccion])

  const delDia = (f: FechaISO) => (mapa.get(f) ?? []).filter((o) => pasaFiltro(o, filtro))
  const proximos = Array.from({ length: DIAS_PROXIMOS }, (_, i) => sumarDias(hoy, i + 1)).flatMap((f) =>
    delDia(f).filter((o) => !o.completada),
  )

  const irAMes = (delta: number) => {
    const n = normalizarMes(anio, mes + delta)
    setSeleccion(ajustarDia(n.anio, n.mes, Number(seleccion.slice(8))))
  }

  function teclado(e: KeyboardEvent) {
    const mover: Record<string, () => void> = {
      ArrowLeft: () => setSeleccion(sumarDias(seleccion, -1)),
      ArrowRight: () => setSeleccion(sumarDias(seleccion, 1)),
      ArrowUp: () => setSeleccion(sumarDias(seleccion, -7)),
      ArrowDown: () => setSeleccion(sumarDias(seleccion, 7)),
      PageUp: () => irAMes(-1),
      PageDown: () => irAMes(1),
      Home: () => setSeleccion(hoy),
    }
    const accion = mover[e.key]
    if (accion) {
      e.preventDefault()
      accion()
    }
  }

  const seleccionadas = delDia(seleccion)

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Panel className="min-w-0">
        <header className="mb-4 flex flex-wrap items-center gap-2">
          <h1 className="mr-auto font-display text-xl font-semibold">{formatoMesAnio(anio, mes)}</h1>
          <Boton variante="secundario" tamano="sm" onClick={() => setSeleccion(hoy)}>
            Hoy
          </Boton>
          <BotonIcono etiqueta="Mes anterior" onClick={() => irAMes(-1)}>
            <ChevronLeft className="size-5" />
          </BotonIcono>
          <BotonIcono etiqueta="Mes siguiente" onClick={() => irAMes(1)}>
            <ChevronRight className="size-5" />
          </BotonIcono>
        </header>

        <Segmentado etiqueta="Filtrar por categoría" className="mb-4" opciones={FILTROS} valor={filtro} onCambio={setFiltro} />
        {error && <MensajeError error={error} />}

        <div
          ref={cuadricula}
          role="grid"
          aria-label={`Calendario de ${formatoMesAnio(anio, mes)}. Usa las flechas para moverte y Enter para agregar.`}
          onKeyDown={teclado}
          className="rounded-xl"
        >
          <div role="row" className="grid grid-cols-7 pb-1 text-center text-xs font-medium text-texto-2">
            {DIAS_SEMANA.map((d) => (
              <div role="columnheader" key={d}>
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {dias.map((f, indice) => {
              const lista = delDia(f)
              const fueraDeMes = anioMes(f).mes !== mes
              const esHoy = f === hoy
              const elegido = f === seleccion
              return (
                <button
                  key={f}
                  type="button"
                  role="gridcell"
                  aria-selected={elegido}
                  aria-label={`${formatoFechaLarga(f)}: ${lista.length ? lista.map(textoOcurrencia).join('; ') : 'sin elementos'}`}
                  data-fecha={f}
                  // Solo el día elegido entra en el orden de tabulación
                  tabIndex={elegido ? 0 : -1}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return
                    e.preventDefault()
                    editor.nuevoEvento(f)
                  }}
                  onClick={() => setSeleccion(f)}
                  onDoubleClick={() => editor.nuevoEvento(f)}
                  className={cn(
                    'flex min-h-16 flex-col items-start gap-1 rounded-lg border p-1.5 text-left transition-colors sm:min-h-24',
                    elegido ? 'border-acento bg-seleccion' : 'border-transparent bg-superficie hover:bg-hover',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-6 place-items-center rounded-full text-xs tabular',
                      esHoy ? 'bg-acento font-semibold text-sobre-acento' : fueraDeMes ? 'text-texto-3' : 'text-texto',
                    )}
                  >
                    {Number(f.slice(8))}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {lista.slice(0, MARCAS_POR_CELDA).map((o) => (
                      <Globo key={o.clave} alinear={alineacionDeColumna(indice)} contenido={<DetalleOcurrencia o={o} />}>
                        <MarcaCategoria categoria={o.categoria} sinTitulo className={cn(o.completada && 'opacity-40', '[&>svg]:hidden sm:[&>svg]:block')} />
                      </Globo>
                    ))}
                    {lista.length > MARCAS_POR_CELDA && (
                      <Globo
                        alinear={alineacionDeColumna(indice)}
                        contenido={
                          <span className="flex flex-col gap-1.5">
                            {lista.slice(MARCAS_POR_CELDA).map((o) => (
                              <DetalleOcurrencia key={o.clave} o={o} />
                            ))}
                          </span>
                        }
                      >
                        <span className="text-[11px] text-texto-2">+{lista.length - MARCAS_POR_CELDA}</span>
                      </Globo>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-texto-2" aria-label="Leyenda">
          {ORDEN_CATEGORIAS.map((c: Categoria) => (
            <li key={c} className="flex items-center gap-1.5">
              <MarcaCategoria categoria={c} />
              {CATEGORIAS[c].nombre}
            </li>
          ))}
        </ul>
      </Panel>

      <div className="flex flex-col gap-4">
        <Panel>
          <header className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold">{formatoFechaLarga(seleccion)}</h2>
            <BotonIcono etiqueta="Agregar en este día" onClick={() => editor.nuevoEvento(seleccion)}>
              <Plus className="size-5" />
            </BotonIcono>
          </header>
          {cargando ? (
            <Cargando />
          ) : seleccionadas.length ? (
            <ul className="-mx-2">
              {seleccionadas.map((o) => (
                <OcurrenciaFila key={o.clave} o={o} onAbrir={editor.abrir} enfoque={o.origen.tipo === 'evento' ? enfoque?.get(o.origen.evento.id) : undefined} />
              ))}
            </ul>
          ) : (
            <EstadoVacio titulo="Día libre" descripcion="Doble clic en un día del calendario para agregar algo." />
          )}
          <Boton variante="fantasma" tamano="sm" className="mt-2" icono={<Cake className="size-4" />} onClick={editor.nuevoCumpleanos}>
            Agregar cumpleaños
          </Boton>
        </Panel>

        <Panel>
          <h2 className="mb-3 font-display text-base font-semibold">Próximos {DIAS_PROXIMOS} días</h2>
          {proximos.length ? (
            <ul className="-mx-2">
              {proximos.map((o) => (
                <OcurrenciaFila key={o.clave} o={o} onAbrir={editor.abrir} conFecha={formatoDiaMes(o.fecha)} />
              ))}
            </ul>
          ) : (
            <EstadoVacio titulo="Nada en el horizonte" />
          )}
        </Panel>
      </div>

      {editor.dialogos}
    </div>
  )
}
