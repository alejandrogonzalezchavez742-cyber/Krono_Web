import { formatoDiaMesLargo, formatoHora, formatoMoneda } from '@/lib/formato'
import type { Ocurrencia } from './ocurrencias'

/** Resumen de una ocurrencia en texto: para el globo y para lectores de pantalla. */
export function textoOcurrencia(o: Ocurrencia): string {
  const partes = [o.titulo, formatoDiaMesLargo(o.fecha) + (o.hora ? `, ${formatoHora(o.hora)}` : '')]
  if (o.detalle) partes.push(o.detalle)
  if (o.monto != null) partes.push(formatoMoneda(o.monto))
  if (o.prioritaria) partes.push('Prioritaria')
  if (o.completada) partes.push('Completada')
  if (o.de) partes.push(`De ${o.de}`)
  return partes.join(' · ')
}

/** Contenido del globo: quién o qué, el día y el mes, y el dato clave. */
export function DetalleOcurrencia({ o }: { o: Ocurrencia }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="font-semibold">
        {o.prioritaria && '★ '}
        {o.titulo}
      </span>
      <span>
        {formatoDiaMesLargo(o.fecha)}
        {o.hora && `, ${formatoHora(o.hora)}`}
        {o.etiqueta && ` · ${o.etiqueta}`}
      </span>
      {o.detalle && <span className="opacity-80">{o.detalle}</span>}
      {o.monto != null && <span className="tabular">{formatoMoneda(o.monto)}</span>}
      {o.completada && <span className="opacity-80">Completada</span>}
      {o.de && <span className="opacity-80">Compartido por {o.de}</span>}
    </span>
  )
}
