import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Cargando } from '@/components/ui'
import { useAuth } from './AuthProvider'

export function RutaProtegida({ children }: { children: ReactNode }) {
  const { sesion, cargando } = useAuth()
  const ubicacion = useLocation()
  if (cargando) return <Cargando className="min-h-dvh" />
  if (!sesion) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />
  return children
}
