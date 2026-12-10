import type { CategoriaContacto } from '@/types/database'

export const CATEGORIAS_CONTACTO: { valor: CategoriaContacto; etiqueta: string; avatar: string }[] = [
  { valor: 'trabajo', etiqueta: 'Trabajo', avatar: 'bg-junta' },
  { valor: 'casa', etiqueta: 'Casa', avatar: 'bg-pago' },
  { valor: 'amigos', etiqueta: 'Amigos', avatar: 'bg-cumple' },
  { valor: 'generales', etiqueta: 'Generales', avatar: 'bg-corte' },
]
