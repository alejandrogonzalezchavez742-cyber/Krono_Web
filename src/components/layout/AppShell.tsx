import { CalendarDays, CreditCard, HandCoins, House, KanbanSquare, LogOut, Repeat, Share2, Timer, Users } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { BotonIcono } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useAlarmas } from '@/features/alarmas/useAlarmas'
import { cerrarSesion } from '@/features/auth/AuthProvider'
import { CampanaAvisos } from '@/features/compartir/CampanaAvisos'
import { MiniTemporizador } from '@/features/enfoque/MiniTemporizador'
import { SelectorTema } from '@/features/tema/SelectorTema'

/** Krono primero; enfoque y constancia lo enriquecen; tarjetas y directorio lo alimentan. */
const SECCIONES = [
  {
    titulo: 'Krono',
    enlaces: [
      { a: '/', nombre: 'Hoy', icono: House },
      { a: '/calendario', nombre: 'Calendario', icono: CalendarDays },
      { a: '/tablero', nombre: 'Tablero', icono: KanbanSquare },
    ],
  },
  {
    titulo: 'Ritmo',
    enlaces: [
      { a: '/enfoque', nombre: 'Enfoque', icono: Timer },
      { a: '/constancia', nombre: 'Constancia', icono: Repeat },
    ],
  },
  {
    titulo: 'Registros',
    enlaces: [
      { a: '/tarjetas', nombre: 'Tarjetas', icono: CreditCard },
      { a: '/deudas', nombre: 'Deudas', icono: HandCoins },
      { a: '/directorio', nombre: 'Directorio', icono: Users },
      { a: '/compartido', nombre: 'Compartido', icono: Share2 },
    ],
  },
]

const TODOS = SECCIONES.flatMap((s) => s.enlaces)

export function AppShell() {
  useAlarmas()
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-borde bg-panel px-3 py-4 lg:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="font-display text-lg font-semibold">Krono</span>
        </div>
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-5">
          {SECCIONES.map((s) => (
            <div key={s.titulo}>
              <p className="mb-1 px-2 text-xs font-medium tracking-wide text-texto-3 uppercase">{s.titulo}</p>
              <ul className="flex flex-col gap-0.5">
                {s.enlaces.map((e) => (
                  <li key={e.a}>
                    <NavLink
                      to={e.a}
                      end={e.a === '/'}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium transition-colors',
                          isActive ? 'bg-seleccion text-acento-texto' : 'text-texto-2 hover:bg-hover hover:text-texto',
                        )
                      }
                    >
                      <e.icono className="size-[18px]" aria-hidden />
                      {e.nombre}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col pb-20 lg:pb-0">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-borde bg-fondo/85 px-4 backdrop-blur">
          <span className="font-display font-semibold lg:hidden">Krono</span>
          <div className="ml-auto flex items-center gap-1">
            <MiniTemporizador />
            <CampanaAvisos />
            <SelectorTema />
            <BotonIcono etiqueta="Cerrar sesión" onClick={() => void cerrarSesion()}>
              <LogOut className="size-[18px]" />
            </BotonIcono>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      {/* Navegación inferior en móvil */}
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-borde bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="grid grid-cols-9">
          {TODOS.map((e) => (
            <li key={e.a}>
              <NavLink
                to={e.a}
                end={e.a === '/'}
                className={({ isActive }) =>
                  cn('flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium', isActive ? 'text-acento-texto' : 'text-texto-2')
                }
              >
                <e.icono className="size-5" aria-hidden />
                {e.nombre}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
