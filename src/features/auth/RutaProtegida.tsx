import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Cargando } from '@/components/ui'
import { useAuth } from './AuthProvider'
import { NuevaContrasena } from './NuevaContrasena'

export function RutaProtegida({ children }: { children: ReactNode }) {
  const { sesion, cargando, recuperando } = useAuth()
  const ubicacion = useLocation()
  if (cargando) return <Cargando className="min-h-dvh" />
  if (!sesion) return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname }} />
  // El enlace de recuperación inicia sesión: antes de entrar, elige contraseña nueva
  if (recuperando) return <NuevaContrasena />
  return children
}
