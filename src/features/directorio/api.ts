import { useMutation, useQuery } from '@tanstack/react-query'
import { llaves, queryClient } from '@/lib/queryClient'
import { sinError, supabase } from '@/lib/supabase'
import type { InsertarDe } from '@/types/database'

export function useContactos() {
  return useQuery({
    queryKey: llaves.contactos,
    queryFn: async () => sinError(await supabase.from('contactos').select('*').order('nombre')),
  })
}

export type DatosContacto = Omit<InsertarDe<'contactos'>, 'user_id'>

const refrescar = () =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: llaves.contactos }),
    // Borrar un contacto desliga sus cumpleaños
    queryClient.invalidateQueries({ queryKey: llaves.cumpleanos }),
  ])

export function useGuardarContacto() {
  return useMutation({
    mutationFn: async ({ id, datos }: { id?: string; datos: DatosContacto }) =>
      id
        ? sinError(await supabase.from('contactos').update(datos).eq('id', id).select().single())
        : sinError(await supabase.from('contactos').insert(datos).select().single()),
    onSuccess: refrescar,
  })
}

export function useEliminarContacto() {
  return useMutation({
    mutationFn: async (id: string) => sinError(await supabase.from('contactos').delete().eq('id', id)),
    onSuccess: refrescar,
  })
}
