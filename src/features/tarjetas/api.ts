import { useMutation, useQuery } from '@tanstack/react-query'
import { llaves, queryClient } from '@/lib/queryClient'
import { ajustarDia, anioMes } from '@/lib/fechas'
import { sinError, supabase } from '@/lib/supabase'
import type { FechaISO, InsertarDe } from '@/types/database'
import { MENSAJE_DATOS_SENSIBLES } from './datosSensibles'

export function useTarjetas() {
  return useQuery({
    queryKey: llaves.tarjetas,
    queryFn: async () => sinError(await supabase.from('tarjetas').select('*').order('nombre')),
  })
}

/** Plazo máximo de una compra a meses (el mismo límite que la base de datos). */
export const MAX_MESES = 60

/**
 * Gastos de todas las tarjetas que pueden tener cargos entre dos fechas
 * (incluidas): los hechos en el rango y las compras a meses anteriores que
 * aún tienen mensualidades. Se reparten con gastosDelPeriodo / cargosDe.
 */
export function useGastosRango(desde: FechaISO, hasta: FechaISO) {
  const { anio, mes } = anioMes(desde)
  const desdeMeses = ajustarDia(anio, mes - MAX_MESES, 1)
  return useQuery({
    queryKey: llaves.gastosRango(desde, hasta),
    queryFn: async () =>
      sinError(
        await supabase
          .from('gastos')
          .select('*')
          .lte('fecha', hasta)
          .or(`fecha.gte.${desde},and(meses.gt.1,fecha.gte.${desdeMeses})`)
          .order('fecha', { ascending: false }),
      ),
  })
}

export type DatosTarjeta = Omit<InsertarDe<'tarjetas'>, 'user_id'>
export type DatosGasto = Omit<InsertarDe<'gastos'>, 'user_id'>

const refrescar = () =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: llaves.tarjetas }),
    queryClient.invalidateQueries({ queryKey: llaves.gastos }),
    queryClient.invalidateQueries({ queryKey: ['compartir'] }),
  ])

export function useGuardarTarjeta() {
  return useMutation({
    mutationFn: async ({ id, datos }: { id?: string; datos: DatosTarjeta }) => {
      const r = id
        ? await supabase.from('tarjetas').update(datos).eq('id', id).select().single()
        : await supabase.from('tarjetas').insert(datos).select().single()
      // La base de datos también rechaza datos sensibles: se explica en lenguaje claro
      if (r.error?.message.includes('chk_tarjetas_sin_datos_sensibles')) {
        throw new Error(`No se guardó la tarjeta. ${MENSAJE_DATOS_SENSIBLES}`)
      }
      return sinError(r)
    },
    onSuccess: refrescar,
  })
}

export function useEliminarTarjeta() {
  return useMutation({
    mutationFn: async (id: string) => sinError(await supabase.from('tarjetas').delete().eq('id', id)),
    onSuccess: refrescar,
  })
}

export function useGuardarGasto() {
  return useMutation({
    mutationFn: async ({ id, datos }: { id?: string; datos: DatosGasto }) =>
      id
        ? sinError(await supabase.from('gastos').update(datos).eq('id', id).select().single())
        : sinError(await supabase.from('gastos').insert(datos).select().single()),
    onSuccess: refrescar,
  })
}

export function useEliminarGasto() {
  return useMutation({
    mutationFn: async (id: string) => sinError(await supabase.from('gastos').delete().eq('id', id)),
    onSuccess: refrescar,
  })
}
