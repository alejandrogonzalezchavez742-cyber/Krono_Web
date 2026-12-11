import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import { Cargando } from '@/components/ui'
import { AppShell } from '@/components/layout/AppShell'
import { EntrarPage } from '@/features/auth/EntrarPage'
import { RutaProtegida } from '@/features/auth/RutaProtegida'
import { EnfoqueProvider } from '@/features/enfoque/EnfoqueProvider'
import { HoyPage } from '@/features/hoy/HoyPage'

/** Cada pantalla secundaria se descarga la primera vez que se abre. */
const diferida = <M,>(cargar: () => Promise<M>, elegir: (m: M) => React.ComponentType) => async () => ({
  Component: elegir(await cargar()),
})

const router = createBrowserRouter([
  { path: '/entrar', element: <EntrarPage /> },
  {
    element: (
      <RutaProtegida>
        {/* El temporizador vive aquí: sigue corriendo al cambiar de pantalla */}
        <EnfoqueProvider>
          <AppShell />
        </EnfoqueProvider>
      </RutaProtegida>
    ),
    hydrateFallbackElement: <Cargando />,
    children: [
      { index: true, element: <HoyPage /> },
      { path: 'calendario', lazy: diferida(() => import('@/features/calendario/CalendarioPage'), (m) => m.CalendarioPage) },
      { path: 'tablero', lazy: diferida(() => import('@/features/eventos/TableroPage'), (m) => m.TableroPage) },
      { path: 'enfoque', lazy: diferida(() => import('@/features/enfoque/EnfoquePage'), (m) => m.EnfoquePage) },
      { path: 'constancia', lazy: diferida(() => import('@/features/constancia/ConstanciaPage'), (m) => m.ConstanciaPage) },
      { path: 'tarjetas', lazy: diferida(() => import('@/features/tarjetas/TarjetasPage'), (m) => m.TarjetasPage) },
      { path: 'deudas', lazy: diferida(() => import('@/features/tarjetas/TarjetasPage'), (m) => m.DeudasPage) },
      { path: 'directorio', lazy: diferida(() => import('@/features/directorio/DirectorioPage'), (m) => m.DirectorioPage) },
      { path: 'compartido', lazy: diferida(() => import('@/features/compartir/CompartidoPage'), (m) => m.CompartidoPage) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
