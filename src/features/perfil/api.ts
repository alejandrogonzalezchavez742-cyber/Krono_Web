import { useMutation, useQuery } from '@tanstack/react-query'
import { llaves, queryClient } from '@/lib/queryClient'
import { sinError, supabase } from '@/lib/supabase'
import type { ActualizarDe, Perfil } from '@/types/database'
import { useAuth } from '@/features/auth/AuthProvider'

/** Valores de respaldo mientras carga el perfil (los mismos defaults del esquema). */
export const PERFIL_POR_DEFECTO: Pick<
  Perfil,
  'minutos_enfoque' | 'minutos_descanso_corto' | 'minutos_descanso_largo' | 'sesiones_por_ciclo' | 'hora_avisos'
> = {
  minutos_enfoque: 25,
  minutos_descanso_corto: 5,
  minutos_descanso_largo: 15,
  sesiones_por_ciclo: 4,
  hora_avisos: '07:00:00',
}

export function usePerfil() {
  const { userId } = useAuth()
  return useQuery({
    queryKey: llaves.perfil,
    enabled: !!userId,
    queryFn: async () => sinError(await supabase.from('perfiles').select('*').eq('id', userId!).maybeSingle()),
  })
}

export function useActualizarPerfil() {
  const { userId } = useAuth()
  return useMutation({
    mutationFn: async (cambios: ActualizarDe<'perfiles'>) =>
      sinError(await supabase.from('perfiles').update(cambios).eq('id', userId!).select().single()),
    onSuccess: (perfil) => queryClient.setQueryData(llaves.perfil, perfil),
  })
}
