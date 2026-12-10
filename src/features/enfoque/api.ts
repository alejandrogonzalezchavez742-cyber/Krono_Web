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
    /**
     * Si la tarea, el hábito o lo compartido desapareció mientras corría el
     * temporizador, el vínculo ya no es válido: se guarda como enfoque libre
     * para no perder el tiempo, y se avisa.
     */
    mutationFn: async (datos: Omit<InsertarDe<'sesiones_enfoque'>, 'user_id'>) => {
      const r = await supabase.from('sesiones_enfoque').insert(datos).select().single()
      if (!r.error) return { sesion: r.data, sinVinculo: false }
      if (datos.evento_id || datos.habito_id || datos.compartido_id) {
        const libre = { ...datos, evento_id: null, habito_id: null, compartido_id: null, tarea_compartida_id: null }
        return { sesion: sinError(await supabase.from('sesiones_enfoque').insert(libre).select().single()), sinVinculo: true }
      }
      throw new Error(r.error.message)
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['enfoque'] }),
        queryClient.invalidateQueries({ queryKey: llaves.habitos }),
        queryClient.invalidateQueries({ queryKey: llaves.constancia }),
      ]),
  })
}
