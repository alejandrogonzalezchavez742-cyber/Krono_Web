/**
 * Tipos de la base de datos, escritos a mano a partir de supabase/schema.sql.
 * Siguen el formato de `supabase gen types typescript`, así que se pueden
 * reemplazar por los generados sin tocar el resto del código:
 *
 *   npx supabase gen types typescript --project-id <id> > src/types/database.ts
 *
 * Se usan alias `type` y no `interface`: supabase-js exige que cada fila
 * sea asignable a Record<string, unknown>, y las interfaces no lo son.
 */

export type Contexto = 'trabajo' | 'casa' | 'amigos'
export type CategoriaContacto = Contexto | 'generales'
export type TipoEvento = 'tarea' | 'junta'
export type EstadoEvento = 'por_hacer' | 'en_progreso' | 'completada'
export type Prioridad = 'alta' | 'media' | 'baja'
export type TipoSesion = 'enfoque' | 'descanso_corto' | 'descanso_largo'

/** Fecha sin hora, 'YYYY-MM-DD'. */
export type FechaISO = string
/** Hora sin fecha, 'HH:MM:SS'. */
export type HoraISO = string
/** Instante con zona, ISO 8601. */
export type Timestamp = string

export type Perfil = {
  id: string
  nombre: string | null
  zona_horaria: string
  hora_avisos: HoraISO
  minutos_enfoque: number
  minutos_descanso_corto: number
  minutos_descanso_largo: number
  sesiones_por_ciclo: number
  creado_en: Timestamp
  actualizado_en: Timestamp
}

export type Evento = {
  id: string
  user_id: string
  tipo: TipoEvento
  titulo: string
  notas: string | null
  fecha: FechaISO | null
  hora: HoraISO | null
  contexto: Contexto | null
  prioridad: Prioridad
  estado: EstadoEvento
  completada_en: Timestamp | null
  pomodoros_estimados: number | null
  alarma_activa: boolean
  alarma_notificada_en: Timestamp | null
  creado_en: Timestamp
  actualizado_en: Timestamp
}

export type Contacto = {
  id: string
  user_id: string
  nombre: string
  telefono: string
  categoria: CategoriaContacto
  notas: string | null
  creado_en: Timestamp
  actualizado_en: Timestamp
}

export type Cumpleanos = {
  id: string
  user_id: string
  nombre: string
  fecha_nacimiento: FechaISO
  anio_conocido: boolean
  contacto_id: string | null
  notas: string | null
  ultimo_aviso_anio: number | null
  creado_en: Timestamp
  actualizado_en: Timestamp
}

export type Tarjeta = {
  id: string
  user_id: string
  nombre: string
  dia_corte: number
  dias_gracia: number | null
  dia_limite_pago: number | null
  activa: boolean
  notas: string | null
  ultimo_aviso_corte: FechaISO | null
  ultimo_aviso_pago: FechaISO | null
  creado_en: Timestamp
  actualizado_en: Timestamp
}

export type Gasto = {
  id: string
  user_id: string
  tarjeta_id: string
  concepto: string
  /** numeric(12,2): PostgREST lo entrega como número. Negativo = devolución. */
  monto: number
  fecha: FechaISO
  notas: string | null
  creado_en: Timestamp
  actualizado_en: Timestamp
}

export type Habito = {
  id: string
  user_id: string
  nombre: string
  descripcion: string | null
  contexto: Contexto | null
  /** 0 = domingo … 6 = sábado */
  dias_semana: number[]
  meta_diaria: number
  minutos_enfoque_meta: number | null
  archivado: boolean
  creado_en: Timestamp
  actualizado_en: Timestamp
}

export type RegistroHabito = {
  id: string
  user_id: string
  habito_id: string
  fecha: FechaISO
  cantidad: number
  nota: string | null
  creado_en: Timestamp
}

export type SesionEnfoque = {
  id: string
  user_id: string
  tipo: TipoSesion
  evento_id: string | null
  habito_id: string | null
  inicio: Timestamp
  fin: Timestamp
  segundos_planeados: number
  segundos_reales: number
  completada: boolean
  nota: string | null
  creado_en: Timestamp
}

export type EnfoquePorEvento = {
  evento_id: string
  user_id: string
  pomodoros: number
  segundos: number
}

export type AvanceHabito = {
  habito_id: string
  user_id: string
  fecha: FechaISO
  cantidad: number
  minutos_enfoque: number
  cumplido: boolean
}

export type ConstanciaDiaria = {
  user_id: string
  fecha: FechaISO
  minutos_enfoque: number
  sesiones_enfoque: number
  tareas_completadas: number
  habitos_cumplidos: number
}

// ---------------------------------------------------------------------------
// Forma que espera supabase-js
// ---------------------------------------------------------------------------

/** Columnas que el servidor rellena solo (id, user_id, fechas de auditoría…). */
type Automaticas = 'id' | 'user_id' | 'creado_en' | 'actualizado_en'

type Opcionales<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>

type Tabla<Row, Insert> = {
  Row: Row
  Insert: Insert
  Update: Partial<Insert>
  Relationships: []
}

type TablaUsuario<Row, ConDefault extends keyof Row> = Tabla<
  Row,
  Opcionales<Row, Extract<keyof Row, Automaticas> | ConDefault>
>

export type Database = {
  __InternalSupabase: { PostgrestVersion: '12' }
  public: {
    Tables: {
      perfiles: Tabla<Perfil, Opcionales<Perfil, Exclude<keyof Perfil, 'id'>>>
      eventos: TablaUsuario<
        Evento,
        | 'tipo'
        | 'notas'
        | 'fecha'
        | 'hora'
        | 'contexto'
        | 'prioridad'
        | 'estado'
        | 'completada_en'
        | 'pomodoros_estimados'
        | 'alarma_activa'
        | 'alarma_notificada_en'
      >
      contactos: TablaUsuario<Contacto, 'categoria' | 'notas'>
      cumpleanos: TablaUsuario<
        Cumpleanos,
        'anio_conocido' | 'contacto_id' | 'notas' | 'ultimo_aviso_anio'
      >
      tarjetas: TablaUsuario<
        Tarjeta,
        | 'dias_gracia'
        | 'dia_limite_pago'
        | 'activa'
        | 'notas'
        | 'ultimo_aviso_corte'
        | 'ultimo_aviso_pago'
      >
      gastos: TablaUsuario<Gasto, 'notas'>
      habitos: TablaUsuario<
        Habito,
        | 'descripcion'
        | 'contexto'
        | 'dias_semana'
        | 'meta_diaria'
        | 'minutos_enfoque_meta'
        | 'archivado'
      >
      registros_habito: TablaUsuario<RegistroHabito, 'cantidad' | 'nota'>
      sesiones_enfoque: TablaUsuario<
        SesionEnfoque,
        'tipo' | 'evento_id' | 'habito_id' | 'completada' | 'nota'
      >
    }
    Views: {
      v_enfoque_por_evento: { Row: EnfoquePorEvento; Relationships: [] }
      v_avance_habitos: { Row: AvanceHabito; Relationships: [] }
      v_constancia_diaria: { Row: ConstanciaDiaria; Relationships: [] }
    }
    Functions: {
      cargar_datos_demo: { Args: Record<string, never>; Returns: undefined }
    }
    Enums: {
      contexto: Contexto
      categoria_contacto: CategoriaContacto
      tipo_evento: TipoEvento
      estado_evento: EstadoEvento
      prioridad: Prioridad
      tipo_sesion: TipoSesion
    }
    CompositeTypes: Record<string, never>
  }
}

export type InsertarDe<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert']
export type ActualizarDe<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update']
