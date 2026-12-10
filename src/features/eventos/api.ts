import { useMutation, useQuery } from '@tanstack/react-query'
import { llaves, queryClient } from '@/lib/queryClient'
import { sinError, supabase } from '@/lib/supabase'
import type { EstadoEvento, Evento, FechaISO, InsertarDe } from '@/types/database'

/** Un cambio en un evento repercute en el calendario, el tablero, Hoy y la constancia. */
const refrescar = () =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: llaves.eventos }),
    queryClient.invalidateQueries({ queryKey: llaves.constancia }),
    // El historial del tablero lo escribe un trigger con cada cambio
    queryClient.invalidateQueries({ queryKey: ['tableros', 'historial'] }),
    queryClient.invalidateQueries({ queryKey: ['compartir'] }),
  ])

export function useEventosRango(desde: FechaISO, hasta: FechaISO) {
  return useQuery({
    queryKey: llaves.eventosRango(desde, hasta),
    queryFn: async () =>
      sinError(await supabase.from('eventos').select('*').gte('fecha', desde).lte('fecha', hasta).order('hora', { nullsFirst: true })),
  })
}

/** Todas mis tareas, de todos los tableros (incluidas las ocultas). */
export function useEventosTablero() {
  return useQuery({
    queryKey: llaves.eventosTablero,
    queryFn: async () =>
      sinError(await supabase.from('eventos').select('*').eq('tipo', 'tarea').order('fecha', { nullsFirst: false }).order('hora')),
  })
}

/** Tiempo enfocado de cada evento, como mapa por id. */
export function useEnfoquePorEvento() {
  return useQuery({
    queryKey: llaves.enfoquePorEvento,
    queryFn: async () => {
      const filas = sinError(await supabase.from('v_enfoque_por_evento').select('*'))
      return new Map((filas ?? []).map((f) => [f.evento_id, f]))
    },
  })
}

export type DatosEvento = Omit<InsertarDe<'eventos'>, 'user_id'>

export function useGuardarEvento() {
  return useMutation({
    mutationFn: async ({ id, datos }: { id?: string; datos: DatosEvento }) =>
      id
        ? sinError(await supabase.from('eventos').update(datos).eq('id', id).select().single())
        : sinError(await supabase.from('eventos').insert(datos).select().single()),
    onSuccess: refrescar,
  })
}

/**
 * Mover una tarjeta en el tablero o marcarla como hecha. Se aplica de forma
 * optimista: la tarjeta cambia de columna al instante y vuelve si falla.
 */
export function useCambiarEstado() {
  return useMutation({
    mutationFn: async ({ id, estado }: { id: string; estado: EstadoEvento }) =>
      sinError(await supabase.from('eventos').update({ estado }).eq('id', id).select().single()),
    onMutate: async ({ id, estado }) => {
      await queryClient.cancelQueries({ queryKey: llaves.eventos })
      const previos = queryClient.getQueriesData<Evento[]>({ queryKey: llaves.eventos })
      // Bajo ['eventos'] puede haber datos que no son listas: se dejan igual
      queryClient.setQueriesData<Evento[]>({ queryKey: llaves.eventos }, (lista) =>
        Array.isArray(lista) ? lista.map((e) => (e.id === id ? { ...e, estado } : e)) : lista,
      )
      return { previos }
    },
    onError: (_e, _v, ctx) => ctx?.previos.forEach(([llave, datos]) => queryClient.setQueryData(llave, datos)),
    onSettled: refrescar,
  })
}

/** Ocultar o mostrar una tarjeta completada en el tablero. */
export function useOcultarEvento() {
  return useMutation({
    mutationFn: async ({ id, oculta }: { id: string; oculta: boolean }) =>
      sinError(await supabase.from('eventos').update({ oculta }).eq('id', id).select().single()),
    onSuccess: refrescar,
  })
}

export function useEliminarEvento() {
  return useMutation({
    mutationFn: async (id: string) => sinError(await supabase.from('eventos').delete().eq('id', id)),
    onSuccess: refrescar,
  })
}

export async function marcarAlarmaNotificada(id: string) {
  sinError(await supabase.from('eventos').update({ alarma_notificada_en: new Date().toISOString() }).eq('id', id))
}
