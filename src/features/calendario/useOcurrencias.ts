import { useMemo } from 'react'
import { anioMes, ajustarDia } from '@/lib/fechas'
import type { FechaISO } from '@/types/database'
import { useAceptados } from '@/features/compartir/api'
import { useCumpleanos } from '@/features/cumpleanos/api'
import { useEventosRango } from '@/features/eventos/api'
import { useGastosRango, useTarjetas } from '@/features/tarjetas/api'
import { construirOcurrencias, MESES_ATRAS_PARA_PAGOS } from './ocurrencias'

/** Todo lo que ocurre entre dos fechas, agrupado por día y ordenado. */
export function useOcurrencias(desde: FechaISO, hasta: FechaISO) {
  const { anio, mes } = anioMes(desde)
  // Los gastos se piden desde antes para totalizar periodos cuyo pago cae en el rango
  const desdeGastos = ajustarDia(anio, mes - MESES_ATRAS_PARA_PAGOS - 1, 1)

  const eventos = useEventosRango(desde, hasta)
  const cumpleanos = useCumpleanos()
  const tarjetas = useTarjetas()
  const gastos = useGastosRango(desdeGastos, hasta)
  const compartidos = useAceptados()

  const consultas = [eventos, cumpleanos, tarjetas, gastos]
  const mapa = useMemo(
    () =>
      construirOcurrencias(
        {
          eventos: eventos.data ?? [],
          cumpleanos: cumpleanos.data ?? [],
          tarjetas: tarjetas.data ?? [],
          gastos: gastos.data ?? [],
          compartidos: compartidos.data ?? [],
        },
        desde,
        hasta,
      ),
    [eventos.data, cumpleanos.data, tarjetas.data, gastos.data, compartidos.data, desde, hasta],
  )

  return {
    mapa,
    cargando: consultas.some((c) => c.isPending),
    error: consultas.find((c) => c.error)?.error ?? null,
  }
}
