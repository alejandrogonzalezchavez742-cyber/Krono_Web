import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error(
    'Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY. Copia .env.example a .env.local y rellénalas.',
  )
}

/**
 * Cliente único de Supabase. La clave anon es pública: la seguridad la da
 * Row Level Security en la base de datos (ver supabase/schema.sql).
 */
export const supabase = createClient<Database>(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true },
})

/** Convierte la respuesta de Supabase en datos o en una excepción para TanStack Query. */
export function sinError<T>(respuesta: { data: T; error: { message: string } | null }): T {
  if (respuesta.error) throw new Error(respuesta.error.message)
  return respuesta.data
}
