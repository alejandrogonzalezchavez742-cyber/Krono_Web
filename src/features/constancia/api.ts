import { useMutation, useQuery } from '@tanstack/react-query'
import { llaves, queryClient } from '@/lib/queryClient'
import { sinError, supabase } from '@/lib/supabase'
import type { FechaISO, InsertarDe } from '@/types/database'

/** Días hacia atrás que cubren el mapa de constancia (≈ 6 meses). */
export const DIAS_HISTORIAL = 182

export function useHabitos() {
  return useQuery({
    queryKey: llaves.habitos,
    queryFn: async () => sinError(await supabase.from('habitos').select('*').eq('archivado', false).order('creado_en')),
  })
}

/** Avance diario de cada hábito (registros manuales + minutos de enfoque). */
export function useAvanceHabitos(desde: FechaISO) {
  return useQuery({
    queryKey: [...llaves.avanceHabitos, desde],
    queryFn: async () => sinError(await supabase.from('v_avance_habitos').select('*').gte('fecha', desde)) ?? [],
  })
}

export function useConstancia(desde: FechaISO) {
  return useQuery({
    queryKey: [...llaves.constancia, desde],
    queryFn: async () => sinError(await supabase.from('v_constancia_diaria').select('*').gte('fecha', desde).order('fecha')) ?? [],
  })
}

const refrescar = () =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: llaves.habitos }),
    queryClient.invalidateQueries({ queryKey: llaves.constancia }),
  ])

export type DatosHabito = Omit<InsertarDe<'habitos'>, 'user_id'>

export function useGuardarHabito() {
  return useMutation({
    mutationFn: async ({ id, datos }: { id?: string; datos: DatosHabito }) =>
      id
        ? sinError(await supabase.from('habitos').update(datos).eq('id', id).select().single())
        : sinError(await supabase.from('habitos').insert(datos).select().single()),
    onSuccess: refrescar,
  })
}

/** Archivar conserva el historial; eliminar lo borra todo. */
export function useArchivarHabito() {
  return useMutation({
    mutationFn: async (id: string) => sinError(await supabase.from('habitos').update({ archivado: true }).eq('id', id)),
    onSuccess: refrescar,
  })
}

/**
 * Fija la cantidad de un hábito en un día. 0 borra el registro.
 * Usa upsert sobre (habito_id, fecha): no se duplican filas aunque se pulse dos veces.
 */
export function useRegistrarHabito() {
  return useMutation({
    mutationFn: async ({ habitoId, fecha, cantidad }: { habitoId: string; fecha: FechaISO; cantidad: number }) => {
      if (cantidad <= 0) {
        sinError(await supabase.from('registros_habito').delete().eq('habito_id', habitoId).eq('fecha', fecha))
        return
      }
      sinError(
        await supabase
          .from('registros_habito')
          .upsert({ habito_id: habitoId, fecha, cantidad }, { onConflict: 'habito_id,fecha' }),
      )
    },
    onSuccess: refrescar,
  })
}
