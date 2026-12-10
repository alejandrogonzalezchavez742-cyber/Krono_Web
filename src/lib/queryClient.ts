import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
})

/**
 * Llaves de caché centralizadas. Invalidar un prefijo (por ejemplo ['eventos'])
 * refresca el calendario, el tablero y el panel Hoy a la vez.
 */
export const llaves = {
  perfil: ['perfil'] as const,
  eventos: ['eventos'] as const,
  eventosRango: (desde: string, hasta: string) => ['eventos', 'rango', desde, hasta] as const,
  eventosTablero: ['eventos', 'tablero'] as const,
  enfoquePorEvento: ['enfoque', 'por-evento'] as const,
  sesiones: ['enfoque', 'sesiones'] as const,
  cumpleanos: ['cumpleanos'] as const,
  tarjetas: ['tarjetas'] as const,
  gastos: ['gastos'] as const,
  gastosRango: (desde: string, hasta: string) => ['gastos', 'rango', desde, hasta] as const,
  contactos: ['contactos'] as const,
  habitos: ['habitos'] as const,
  avanceHabitos: ['habitos', 'avance'] as const,
  constancia: ['constancia'] as const,
}
