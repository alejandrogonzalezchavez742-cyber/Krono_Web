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
export type TipoCompartido = 'cumpleanos' | 'tarjeta' | 'evento' | 'tablero'
export type EstadoCompartido = 'pendiente' | 'aceptado' | 'rechazado'
export type TipoAviso =
  | 'compartido_nuevo'
  | 'compartido_aceptado'
  | 'compartido_rechazado'
  | 'compartido_quitado'
  | 'nota_nueva'
  | 'enfoque_terminado'
  | 'tarea_movida'
  | 'corte_proximo'
  | 'pago_proximo'
  | 'tarea_vence'
  | 'tarea_por_vencer'
  | 'resumen_dia'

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
  /** Día del último resumen matutino enviado */
  ultimo_resumen: FechaISO | null
  creado_en: Timestamp
  actualizado_en: Timestamp
}

export type AccionTarea = 'creada' | 'editada' | 'movida' | 'completada' | 'reabierta' | 'ocultada' | 'mostrada' | 'eliminada'

/** Quién cambió qué en una tarjeta. Lo escribe un trigger, nunca el cliente. */
export type HistorialTarea = {
  id: string
  tablero_id: string
  evento_id: string
  titulo: string
  autor_id: string | null
  autor_nombre: string
  accion: AccionTarea
  /** "Por hacer → En progreso", "título, fecha límite"… */
  detalle: string | null
  creado_en: Timestamp
}

export type Tablero = {
  id: string
  user_id: string
  nombre: string
  /** "Proyecto terminado" */
  terminado: boolean
  terminado_en: Timestamp | null
  /** En la papelera desde esta fecha; se borra solo a los 15 días */
  eliminado_en: Timestamp | null
  creado_en: Timestamp
  actualizado_en: Timestamp
}

export type Evento = {
  id: string
  user_id: string
  /** Toda tarea vive en un tablero; las juntas no */
  tablero_id: string | null
  tipo: TipoEvento
  titulo: string
  notas: string | null
  fecha: FechaISO | null
  hora: HoraISO | null
  contexto: Contexto | null
  prioridad: Prioridad
  estado: EstadoEvento
  completada_en: Timestamp | null
  /** Solo las completadas se pueden ocultar del tablero */
  oculta: boolean
  /** Muestra el temporizador en la tarjeta */
  con_enfoque: boolean
  alarma_activa: boolean
  alarma_notificada_en: Timestamp | null
  /** Cuándo se avisó "faltan 15 minutos" */
  aviso_previo_en: Timestamp | null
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
  /** 'persona': alguien a quien le debo; solo tiene día de pago (guardado en dia_corte) */
  tipo: 'tarjeta' | 'persona'
  /** En una persona, el día de pago */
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
  /** 1 = de contado; más = compra a meses, un cargo por mes desde la compra */
  meses: number
  con_intereses: boolean
  /** Total a pagar con intereses; solo si con_intereses. Sin intereses, se reparte `monto`. */
  monto_total: number | null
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
  /** Tarea o tablero que otra persona me compartió */
  compartido_id: string | null
  /** Tarjeta concreta, si lo compartido es un tablero */
  tarea_compartida_id: string | null
  inicio: Timestamp
  fin: Timestamp
  segundos_planeados: number
  segundos_reales: number
  completada: boolean
  nota: string | null
  creado_en: Timestamp
}

export type Compartido = {
  id: string
  propietario_id: string
  destinatario_id: string
  propietario_nombre: string
  destinatario_correo: string
  tipo: TipoCompartido
  recurso_id: string
  incluir_monto: boolean
  mensaje: string | null
  estado: EstadoCompartido
  creado_en: Timestamp
  respondido_en: Timestamp | null
}

export type NotaCompartida = {
  id: string
  compartido_id: string
  /** Tarjeta del tablero compartido sobre la que va la nota */
  evento_id: string | null
  autor_id: string
  /** Lo pone la base de datos */
  autor_nombre: string | null
  texto: string
  creado_en: Timestamp
}

export type Aviso = {
  id: string
  user_id: string
  tipo: TipoAviso
  texto: string
  compartido_id: string | null
  leido: boolean
  creado_en: Timestamp
}

/** Lo que devuelve rpc('recibidos'): solo los campos que el propietario comparte. */
export type Recibido = {
  id: string
  estado: Exclude<EstadoCompartido, 'rechazado'>
  propietario_nombre: string
  mensaje: string | null
  incluir_monto: boolean
  creado_en: Timestamp
} & (
  | { tipo: 'cumpleanos'; datos: Pick<Cumpleanos, 'nombre' | 'fecha_nacimiento' | 'anio_conocido'> | null }
  | {
      tipo: 'tarjeta'
      datos:
        | (Pick<Tarjeta, 'nombre' | 'dia_corte' | 'dias_gracia' | 'dia_limite_pago' | 'activa'> & {
            /** Falta en lo compartido antes de existir las personas */
            tipo?: Tarjeta['tipo']
            /** Ya con las mensualidades repartidas en su día */
            gastos_por_dia: { fecha: FechaISO; monto: number }[] | null
          })
        | null
    }
  | { tipo: 'evento'; datos: Pick<Evento, 'id' | 'titulo' | 'tipo' | 'fecha' | 'hora' | 'contexto' | 'prioridad' | 'estado'> | null }
  | {
      tipo: 'tablero'
      datos: {
        tablero_id: string
        nombre: string
        terminado: boolean
        tareas: Pick<Evento, 'id' | 'titulo' | 'fecha' | 'hora' | 'contexto' | 'prioridad' | 'estado' | 'con_enfoque'>[]
      } | null
    }
)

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
      tableros: TablaUsuario<Tablero, 'terminado' | 'terminado_en' | 'eliminado_en'>
      eventos: TablaUsuario<
        Evento,
        | 'tablero_id'
        | 'oculta'
        | 'con_enfoque'
        | 'tipo'
        | 'notas'
        | 'fecha'
        | 'hora'
        | 'contexto'
        | 'prioridad'
        | 'estado'
        | 'completada_en'
        | 'alarma_activa'
        | 'alarma_notificada_en'
        | 'aviso_previo_en'
      >
      contactos: TablaUsuario<Contacto, 'categoria' | 'notas'>
      cumpleanos: TablaUsuario<
        Cumpleanos,
        'anio_conocido' | 'contacto_id' | 'notas' | 'ultimo_aviso_anio'
      >
      tarjetas: TablaUsuario<
        Tarjeta,
        | 'tipo'
        | 'dias_gracia'
        | 'dia_limite_pago'
        | 'activa'
        | 'notas'
        | 'ultimo_aviso_corte'
        | 'ultimo_aviso_pago'
      >
      gastos: TablaUsuario<Gasto, 'notas' | 'meses' | 'con_intereses' | 'monto_total'>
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
        'tipo' | 'evento_id' | 'habito_id' | 'compartido_id' | 'tarea_compartida_id' | 'completada' | 'nota'
      >
      /** Se crean por rpc('compartir'); el propietario puede borrarlos */
      compartidos: Tabla<Compartido, never>
      notas_compartidas: Tabla<NotaCompartida, Opcionales<NotaCompartida, 'id' | 'autor_id' | 'autor_nombre' | 'evento_id' | 'creado_en'>>
      avisos: Tabla<Aviso, Partial<Pick<Aviso, 'leido'>>>
      historial_tareas: Tabla<HistorialTarea, never>
    }
    Views: {
      v_enfoque_por_evento: { Row: EnfoquePorEvento; Relationships: [] }
      v_avance_habitos: { Row: AvanceHabito; Relationships: [] }
      v_constancia_diaria: { Row: ConstanciaDiaria; Relationships: [] }
    }
    Functions: {
      cargar_datos_demo: { Args: Record<string, never>; Returns: undefined }
      compartir: {
        Args: { p_correo: string; p_tipo: TipoCompartido; p_recurso_id: string; p_incluir_monto?: boolean; p_mensaje?: string | null }
        Returns: Compartido
      }
      responder_compartido: { Args: { p_id: string; p_aceptar: boolean }; Returns: Compartido }
      recibidos: { Args: Record<string, never>; Returns: Recibido[] }
      mover_tarea_compartida: { Args: { p_compartido: string; p_evento: string; p_estado: EstadoEvento }; Returns: undefined }
    }
    Enums: {
      contexto: Contexto
      categoria_contacto: CategoriaContacto
      tipo_evento: TipoEvento
      estado_evento: EstadoEvento
      prioridad: Prioridad
      tipo_sesion: TipoSesion
      tipo_compartido: TipoCompartido
      estado_compartido: EstadoCompartido
      tipo_aviso: TipoAviso
      accion_tarea: AccionTarea
    }
    CompositeTypes: Record<string, never>
  }
}

export type InsertarDe<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert']
export type ActualizarDe<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update']
