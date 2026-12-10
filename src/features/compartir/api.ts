import { useMutation, useQuery } from '@tanstack/react-query'
import { queryClient } from '@/lib/queryClient'
import { sinError, supabase } from '@/lib/supabase'
import type { EstadoEvento, Recibido, TipoCompartido } from '@/types/database'
import { useAuth } from '@/features/auth/AuthProvider'

/** Cada cuánto se revisan avisos y envíos nuevos (no requiere Realtime). */
const REVISAR_CADA_MS = 30_000

export const llavesCompartir = {
  todo: ['compartir'] as const,
  enviados: ['compartir', 'enviados'] as const,
  recibidos: ['compartir', 'recibidos'] as const,
  notas: (compartidoId: string) => ['compartir', 'notas', compartidoId] as const,
  notasTablero: (tableroId: string) => ['compartir', 'notas-tablero', tableroId] as const,
  avisos: ['compartir', 'avisos'] as const,
}

const refrescar = () => queryClient.invalidateQueries({ queryKey: llavesCompartir.todo })

/** Lo que yo compartí, con su estado. */
export function useEnviados() {
  const { userId } = useAuth()
  return useQuery({
    queryKey: llavesCompartir.enviados,
    enabled: !!userId,
    refetchInterval: REVISAR_CADA_MS,
    queryFn: async () =>
      sinError(await supabase.from('compartidos').select('*').eq('propietario_id', userId!).order('creado_en', { ascending: false })),
  })
}

/** Lo que me compartieron (pendiente o aceptado). */
export function useRecibidos() {
  return useQuery({
    queryKey: llavesCompartir.recibidos,
    refetchInterval: REVISAR_CADA_MS,
    queryFn: async () => (sinError(await supabase.rpc('recibidos')) ?? []) as Recibido[],
  })
}

export function useAceptados() {
  const r = useRecibidos()
  return { ...r, data: r.data?.filter((x) => x.estado === 'aceptado') }
}

export interface DatosCompartir {
  correo: string
  tipo: TipoCompartido
  recursoId: string
  incluirMonto?: boolean
  mensaje?: string | null
}

export function useCompartir() {
  return useMutation({
    mutationFn: async (d: DatosCompartir) =>
      sinError(
        await supabase.rpc('compartir', {
          p_correo: d.correo,
          p_tipo: d.tipo,
          p_recurso_id: d.recursoId,
          p_incluir_monto: d.incluirMonto ?? false,
          p_mensaje: d.mensaje ?? null,
        }),
      ),
    onSuccess: refrescar,
  })
}

export function useResponder() {
  return useMutation({
    mutationFn: async ({ id, aceptar }: { id: string; aceptar: boolean }) =>
      sinError(await supabase.rpc('responder_compartido', { p_id: id, p_aceptar: aceptar })),
    // También si falla: el propietario pudo haberlo quitado mientras tanto
    onSettled: refrescar,
  })
}

/** El propietario deja de compartir. */
export function useQuitarCompartido() {
  return useMutation({
    mutationFn: async (id: string) => sinError(await supabase.from('compartidos').delete().eq('id', id)),
    onSuccess: refrescar,
  })
}

export const LIMITE_NOTA = 140

export function useNotas(compartidoId: string) {
  return useQuery({
    queryKey: llavesCompartir.notas(compartidoId),
    refetchInterval: REVISAR_CADA_MS,
    queryFn: async () =>
      sinError(await supabase.from('notas_compartidas').select('*').eq('compartido_id', compartidoId).order('creado_en')),
  })
}

export function useAgregarNota() {
  return useMutation({
    mutationFn: async ({ compartidoId, eventoId, texto }: { compartidoId: string; eventoId?: string | null; texto: string }) =>
      sinError(await supabase.from('notas_compartidas').insert({ compartido_id: compartidoId, evento_id: eventoId ?? null, texto: texto.trim() })),
    onSuccess: (_d, v) => queryClient.invalidateQueries({ queryKey: llavesCompartir.notas(v.compartidoId) }),
  })
}

export function useBorrarNota() {
  return useMutation({
    mutationFn: async ({ id }: { id: string; compartidoId: string }) => sinError(await supabase.from('notas_compartidas').delete().eq('id', id)),
    onSuccess: (_d, v) => queryClient.invalidateQueries({ queryKey: llavesCompartir.notas(v.compartidoId) }),
  })
}

/** Notas que dejaron en las tarjetas de mi tablero quienes lo recibieron. */
export function useNotasDeTablero(tableroId: string | undefined, eventoIds: string[]) {
  return useQuery({
    queryKey: [...llavesCompartir.notasTablero(tableroId ?? ''), eventoIds.join(',')],
    enabled: !!tableroId && eventoIds.length > 0,
    refetchInterval: REVISAR_CADA_MS,
    queryFn: async () =>
      sinError(await supabase.from('notas_compartidas').select('*').in('evento_id', eventoIds).order('creado_en')),
  })
}

/** Quien recibe un tablero mueve una de sus tarjetas a otra columna. */
export function useMoverTareaCompartida() {
  return useMutation({
    mutationFn: async (v: { compartidoId: string; eventoId: string; estado: EstadoEvento }) =>
      sinError(await supabase.rpc('mover_tarea_compartida', { p_compartido: v.compartidoId, p_evento: v.eventoId, p_estado: v.estado })),
    // Se ve el cambio al instante; si falla, se vuelve a pedir el tablero
    onMutate: async (v) => {
      await queryClient.cancelQueries({ queryKey: llavesCompartir.recibidos })
      const antes = queryClient.getQueryData<Recibido[]>(llavesCompartir.recibidos)
      queryClient.setQueryData<Recibido[]>(llavesCompartir.recibidos, (lista) =>
        lista?.map((r) =>
          r.id === v.compartidoId && r.tipo === 'tablero' && r.datos
            ? { ...r, datos: { ...r.datos, tareas: r.datos.tareas.map((t) => (t.id === v.eventoId ? { ...t, estado: v.estado } : t)) } }
            : r,
        ),
      )
      return { antes }
    },
    onError: (_e, _v, ctx) => ctx?.antes && queryClient.setQueryData(llavesCompartir.recibidos, ctx.antes),
    onSettled: () => {
      void refrescar()
      void queryClient.invalidateQueries({ queryKey: ['tableros', 'historial'] })
    },
  })
}

export function useAvisos() {
  return useQuery({
    queryKey: llavesCompartir.avisos,
    refetchInterval: REVISAR_CADA_MS,
    // Para que la notificación llegue aunque estés en otra pestaña
    refetchIntervalInBackground: true,
    queryFn: async () => sinError(await supabase.from('avisos').select('*').order('creado_en', { ascending: false }).limit(30)),
  })
}

export function useMarcarAvisosLeidos() {
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length) sinError(await supabase.from('avisos').update({ leido: true }).in('id', ids))
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: llavesCompartir.avisos }),
  })
}

