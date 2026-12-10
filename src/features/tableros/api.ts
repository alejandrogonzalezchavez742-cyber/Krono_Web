import { useMutation, useQuery } from '@tanstack/react-query'
import { llaves, queryClient } from '@/lib/queryClient'
import { sinError, supabase } from '@/lib/supabase'

export const llaveTableros = ['tableros'] as const
const llavePapelera = ['tableros', 'papelera'] as const

/** Días que un tablero eliminado se puede restaurar. */
export const DIAS_PAPELERA = 15
const MS_DIA = 86_400_000

/** Tableros vigentes (los de la papelera no cuentan). */
export function useTableros() {
  return useQuery({
    queryKey: llaveTableros,
    queryFn: async () =>
      sinError(await supabase.from('tableros').select('*').is('eliminado_en', null).order('terminado').order('creado_en')),
  })
}

/** Tableros en la papelera, del más reciente al más antiguo. */
export function usePapelera() {
  return useQuery({
    queryKey: llavePapelera,
    queryFn: async () => {
      // Respaldo de la limpieza diaria del servidor: lo vencido de mi cuenta se borra ya
      const limite = new Date(Date.now() - DIAS_PAPELERA * MS_DIA).toISOString()
      sinError(await supabase.from('tableros').delete().lt('eliminado_en', limite))
      return sinError(
        await supabase.from('tableros').select('*').not('eliminado_en', 'is', null).order('eliminado_en', { ascending: false }),
      )
    },
  })
}

/** Días que le quedan a un tablero en la papelera (al menos 0). */
export function diasRestantes(eliminadoEn: string, ahora = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(eliminadoEn).getTime() + DIAS_PAPELERA * MS_DIA - ahora) / MS_DIA))
}

// Mover a la papelera o restaurar cambia lo que se ve en casi todas las pantallas
const refrescarTodo = () => queryClient.invalidateQueries()

const refrescar = () =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: llaveTableros }),
    queryClient.invalidateQueries({ queryKey: llaves.eventos }),
    queryClient.invalidateQueries({ queryKey: ['compartir'] }),
  ])

export function useGuardarTablero() {
  return useMutation({
    mutationFn: async ({ id, nombre }: { id?: string; nombre: string }) =>
      id
        ? sinError(await supabase.from('tableros').update({ nombre: nombre.trim() }).eq('id', id).select().single())
        : sinError(await supabase.from('tableros').insert({ nombre: nombre.trim() }).select().single()),
    onSuccess: refrescar,
  })
}

/** Marca o desmarca "Proyecto terminado". */
export function useTerminarTablero() {
  return useMutation({
    mutationFn: async ({ id, terminado }: { id: string; terminado: boolean }) =>
      sinError(
        await supabase
          .from('tableros')
          .update({ terminado, terminado_en: terminado ? new Date().toISOString() : null })
          .eq('id', id)
          .select()
          .single(),
      ),
    onSuccess: refrescar,
  })
}

/** Manda el tablero a la papelera: sus tareas dejan de verse hasta que se restaure. */
export function useEliminarTablero() {
  return useMutation({
    mutationFn: async (id: string) =>
      sinError(await supabase.from('tableros').update({ eliminado_en: new Date().toISOString() }).eq('id', id).select().single()),
    onSuccess: refrescarTodo,
  })
}

export function useRestaurarTablero() {
  return useMutation({
    mutationFn: async (id: string) =>
      sinError(await supabase.from('tableros').update({ eliminado_en: null }).eq('id', id).select().single()),
    onSuccess: refrescarTodo,
  })
}

/** Borra para siempre un tablero de la papelera, con sus tareas e historial. */
export function useBorrarDefinitivo() {
  return useMutation({
    mutationFn: async (id: string) =>
      sinError(await supabase.from('tableros').delete().eq('id', id).not('eliminado_en', 'is', null)),
    onSuccess: refrescarTodo,
  })
}

/** Garantiza que exista al menos un tablero y devuelve el id del primero abierto. */
export async function asegurarTablero(): Promise<string> {
  const existentes = sinError(
    await supabase.from('tableros').select('id, terminado').is('eliminado_en', null).order('terminado').order('creado_en').limit(1),
  )
  if (existentes?.[0]) return existentes[0].id
  const nuevo = sinError(await supabase.from('tableros').insert({ nombre: 'Mi tablero' }).select('id').single())
  await queryClient.invalidateQueries({ queryKey: llaveTableros })
  return nuevo!.id
}

/** Últimos cambios de un tablero (propio o compartido conmigo). */
export function useHistorial(tableroId: string | null | undefined) {
  return useQuery({
    queryKey: ['tableros', 'historial', tableroId],
    enabled: !!tableroId,
    refetchInterval: 30_000,
    queryFn: async () =>
      sinError(
        await supabase.from('historial_tareas').select('*').eq('tablero_id', tableroId!).order('creado_en', { ascending: false }).limit(100),
      ) ?? [],
  })
}
