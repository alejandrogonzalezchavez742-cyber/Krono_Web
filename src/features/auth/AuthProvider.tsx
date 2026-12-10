import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { queryClient } from '@/lib/queryClient'
import { supabase } from '@/lib/supabase'

interface ContextoAuth {
  sesion: Session | null
  cargando: boolean
  userId: string | null
  /** Entró con el enlace de "olvidé mi contraseña": debe elegir una nueva */
  recuperando: boolean
  terminarRecuperacion: () => void
}

const Contexto = createContext<ContextoAuth | null>(null)

// Se lee al cargar, antes de que Supabase limpie la URL: el evento
// PASSWORD_RECOVERY puede llegar antes de que React se suscriba
const llegoConEnlaceDeRecuperacion = /type=recovery/.test(window.location.hash)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null>(null)
  const [cargando, setCargando] = useState(true)
  const usuarioAnterior = useRef<string | null | undefined>(undefined)
  const [recuperando, setRecuperando] = useState(llegoConEnlaceDeRecuperacion)

  useEffect(() => {
    // Al salir o cambiar de cuenta (también desde otra pestaña) no deben quedar
    // en memoria datos de la cuenta anterior
    const aplicar = (nueva: Session | null) => {
      const id = nueva?.user.id ?? null
      if (usuarioAnterior.current !== undefined && usuarioAnterior.current !== id) queryClient.clear()
      usuarioAnterior.current = id
      setSesion(nueva)
    }
    void supabase.auth.getSession().then(({ data }) => {
      aplicar(data.session)
      setCargando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((evento, nueva) => {
      aplicar(nueva)
      if (evento === 'PASSWORD_RECOVERY') setRecuperando(true)
      if (evento === 'SIGNED_OUT') setRecuperando(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return (
    <Contexto value={{ sesion, cargando, userId: sesion?.user.id ?? null, recuperando, terminarRecuperacion: () => setRecuperando(false) }}>
      {children}
    </Contexto>
  )
}

export function useAuth(): ContextoAuth {
  const ctx = use(Contexto)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}

export const cerrarSesion = () => supabase.auth.signOut()
