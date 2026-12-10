import { useMutation, useQuery } from '@tanstack/react-query'
import { llaves, queryClient } from '@/lib/queryClient'
import { sinError, supabase } from '@/lib/supabase'
import type { FechaISO, InsertarDe } from '@/types/database'

export function useTarjetas() {
  return useQuery({
    queryKey: llaves.tarjetas,
    queryFn: async () => sinError(await supabase.from('tarjetas').select('*').order('nombre')),
  })
}

/** Gastos de todas las tarjetas entre dos fechas (incluidas). */
export function useGastosRango(desde: FechaISO, hasta: FechaISO) {
  return useQuery({
    queryKey: llaves.gastosRango(desde, hasta),
    queryFn: async () =>
      sinError(
        await supabase.from('gastos').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha', { ascending: false }),
      ),
  })
}

export type DatosTarjeta = Omit<InsertarDe<'tarjetas'>, 'user_id'>
export type DatosGasto = Omit<InsertarDe<'gastos'>, 'user_id'>

const refrescar = () =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: llaves.tarjetas }),
    queryClient.invalidateQueries({ queryKey: llaves.gastos }),
  ])

export function useGuardarTarjeta() {
  return useMutation({
    mutationFn: async ({ id, datos }: { id?: string; datos: DatosTarjeta }) =>
      id
        ? sinError(await supabase.from('tarjetas').update(datos).eq('id', id).select().single())
        : sinError(await supabase.from('tarjetas').insert(datos).select().single()),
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
