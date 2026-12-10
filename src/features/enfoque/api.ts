import { useMutation, useQuery } from '@tanstack/react-query'
import { llaves, queryClient } from '@/lib/queryClient'
import { sinError, supabase } from '@/lib/supabase'
import type { InsertarDe } from '@/types/database'

/** Sesiones de las últimas 24 horas, para el resumen de la página de enfoque. */
export function useSesionesRecientes() {
  return useQuery({
    queryKey: llaves.sesiones,
    queryFn: async () => {
      const desde = new Date(Date.now() - 86_400_000).toISOString()
      return sinError(
        await supabase.from('sesiones_enfoque').select('*').eq('tipo', 'enfoque').gte('inicio', desde).order('inicio', { ascending: false }),
      )
    },
  })
}

export function useRegistrarSesion() {
  return useMutation({
    mutationFn: async (datos: Omit<InsertarDe<'sesiones_enfoque'>, 'user_id'>) =>
      sinError(await supabase.from('sesiones_enfoque').insert(datos).select().single()),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['enfoque'] }),
        queryClient.invalidateQueries({ queryKey: llaves.habitos }),
        queryClient.invalidateQueries({ queryKey: llaves.constancia }),
      ]),
  })
}
