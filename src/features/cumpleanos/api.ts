import { useMutation, useQuery } from '@tanstack/react-query'
import { llaves, queryClient } from '@/lib/queryClient'
import { sinError, supabase } from '@/lib/supabase'
import type { InsertarDe } from '@/types/database'

export function useCumpleanos() {
  return useQuery({
    queryKey: llaves.cumpleanos,
    queryFn: async () => sinError(await supabase.from('cumpleanos').select('*').order('nombre')),
  })
}

export type DatosCumpleanos = Omit<InsertarDe<'cumpleanos'>, 'user_id'>

export function useGuardarCumpleanos() {
  return useMutation({
    mutationFn: async ({ id, datos }: { id?: string; datos: DatosCumpleanos }) =>
      id
        ? sinError(await supabase.from('cumpleanos').update(datos).eq('id', id).select().single())
        : sinError(await supabase.from('cumpleanos').insert(datos).select().single()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: llaves.cumpleanos }),
  })
}

export function useEliminarCumpleanos() {
  return useMutation({
    mutationFn: async (id: string) => sinError(await supabase.from('cumpleanos').delete().eq('id', id)),
    // Borrar el original también retira lo que se compartió de él
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: llaves.cumpleanos }),
        queryClient.invalidateQueries({ queryKey: ['compartir'] }),
      ]),
  })
}
