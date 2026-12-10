-- =====================================================================
--  KRONO WEB · Esquema de base de datos (Supabase / PostgreSQL 15+)
--
--  Ejecútalo completo en Supabase > SQL Editor. Es IDEMPOTENTE: puedes
--  correrlo varias veces sin perder datos.
--
--  Modelo:
--    El EVENTO de Krono (tarea o junta) es el centro. Alrededor de él:
--      * sesiones_enfoque  (Pomodoro)  → se vinculan a un evento o a un hábito
--      * habitos + registros_habito    → la constancia diaria
--      * cumpleanos, tarjetas, gastos  → reglas recurrentes del calendario
--      * contactos                     → directorio; un cumpleaños puede
--                                        apuntar a su contacto
--
--  Decisiones de diseño (heredadas de Krono):
--    * Ninguna fecha es UNIQUE: caben varios eventos el mismo día.
--    * Cumpleaños (anual) y cortes/pagos (mensual) NO se guardan como filas
--      repetidas: se guarda la regla y la app calcula cada ocurrencia.
--    * Las columnas *_aviso / alarma_notificada_en evitan avisos duplicados.
--
--  Seguridad:
--    * Todas las tablas llevan user_id = auth.uid() y Row Level Security.
--    * Las llaves foráneas entre tablas del usuario son COMPUESTAS
--      (id, user_id): es imposible ligar un gasto a la tarjeta de otra persona
--      aunque alguien conozca su id.
--    * Las vistas usan security_invoker, así que respetan RLS.
-- =====================================================================


-- ---------------------------------------------------------------------
-- Tipos enumerados
-- ---------------------------------------------------------------------
do $$ begin
    create type public.contexto as enum ('trabajo', 'casa', 'amigos');
exception when duplicate_object then null; end $$;

do $$ begin
    create type public.categoria_contacto as enum ('trabajo', 'casa', 'amigos', 'generales');
exception when duplicate_object then null; end $$;

do $$ begin
    create type public.tipo_evento as enum ('tarea', 'junta');
exception when duplicate_object then null; end $$;

-- Flujo Kanban (heredado de Ritmo)
do $$ begin
    create type public.estado_evento as enum ('por_hacer', 'en_progreso', 'completada');
exception when duplicate_object then null; end $$;

-- 'alta' es el ★ PRIORITARIA de Krono: siempre se lista primero
do $$ begin
    create type public.prioridad as enum ('alta', 'media', 'baja');
exception when duplicate_object then null; end $$;

-- Modos del temporizador (heredados de ProFokus)
do $$ begin
    create type public.tipo_sesion as enum ('enfoque', 'descanso_corto', 'descanso_largo');
exception when duplicate_object then null; end $$;


-- ---------------------------------------------------------------------
-- Funciones comunes
-- ---------------------------------------------------------------------
create or replace function public.tocar_actualizado_en()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.actualizado_en := now();
    return new;
end;
$$;


-- ---------------------------------------------------------------------
-- PERFILES: preferencias por usuario (1:1 con auth.users)
-- ---------------------------------------------------------------------
create table if not exists public.perfiles (
    id                      uuid        primary key references auth.users (id) on delete cascade,
    nombre                  text        check (char_length(nombre) <= 120),
    -- Zona horaria con la que se agrupan por día las sesiones de enfoque
    zona_horaria            text        not null default 'America/Mexico_City',
    -- A partir de esta hora se avisan cumpleaños, cortes y pagos del día
    hora_avisos             time        not null default '09:00',
    minutos_enfoque         smallint    not null default 25 check (minutos_enfoque between 1 and 180),
    minutos_descanso_corto  smallint    not null default 5  check (minutos_descanso_corto between 1 and 60),
    minutos_descanso_largo  smallint    not null default 15 check (minutos_descanso_largo between 1 and 90),
    -- Enfoques seguidos antes de un descanso largo
    sesiones_por_ciclo      smallint    not null default 4  check (sesiones_por_ciclo between 2 and 12),
    creado_en               timestamptz not null default now(),
    actualizado_en          timestamptz not null default now()
);

drop trigger if exists trg_perfiles_actualizado on public.perfiles;
create trigger trg_perfiles_actualizado
    before update on public.perfiles
    for each row execute function public.tocar_actualizado_en();

-- Crea el perfil automáticamente al registrarse
create or replace function public.crear_perfil_nuevo_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.perfiles (id, nombre)
    values (new.id, new.raw_user_meta_data ->> 'nombre')
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists trg_auth_nuevo_usuario on auth.users;
create trigger trg_auth_nuevo_usuario
    after insert on auth.users
    for each row execute function public.crear_perfil_nuevo_usuario();


-- ---------------------------------------------------------------------
-- EVENTOS: el núcleo de Krono. Tareas (asuntos importantes) y juntas.
--   * fecha NULL = tarea sin fecha (backlog del tablero)
--   * estado     = columna del tablero Kanban
-- ---------------------------------------------------------------------
create table if not exists public.eventos (
    id                    uuid          primary key default gen_random_uuid(),
    user_id               uuid          not null default auth.uid()
                                        references auth.users (id) on delete cascade,
    tipo                  public.tipo_evento   not null default 'tarea',
    titulo                text          not null check (btrim(titulo) <> '' and char_length(titulo) <= 150),
    notas                 text,
    fecha                 date,
    hora                  time,
    contexto              public.contexto,
    prioridad             public.prioridad     not null default 'media',
    estado                public.estado_evento not null default 'por_hacer',
    completada_en         timestamptz,
    -- Cuántos Pomodoros crees que necesita (opcional)
    pomodoros_estimados   smallint      check (pomodoros_estimados between 1 and 40),
    alarma_activa         boolean       not null default false,
    alarma_notificada_en  timestamptz,
    creado_en             timestamptz   not null default now(),
    actualizado_en        timestamptz   not null default now(),

    -- Una junta exige contexto, fecha y hora
    constraint chk_eventos_junta
        check (tipo <> 'junta' or (contexto is not null and fecha is not null and hora is not null)),
    -- No hay alarma sin fecha y hora
    constraint chk_eventos_alarma
        check (not alarma_activa or (fecha is not null and hora is not null)),
    constraint uq_eventos_id_user unique (id, user_id)
);

create index if not exists idx_eventos_user_fecha  on public.eventos (user_id, fecha);
create index if not exists idx_eventos_user_estado on public.eventos (user_id, estado);
create index if not exists idx_eventos_alarmas_pendientes
    on public.eventos (user_id, fecha, hora)
    where alarma_activa and alarma_notificada_en is null;

-- Mantiene completada_en en sincronía con el estado
create or replace function public.sincronizar_completada_en()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if new.estado = 'completada' and (tg_op = 'INSERT' or old.estado <> 'completada') then
        new.completada_en := coalesce(new.completada_en, now());
    elsif new.estado <> 'completada' then
        new.completada_en := null;
    end if;
    return new;
end;
$$;

drop trigger if exists trg_eventos_completada on public.eventos;
create trigger trg_eventos_completada
    before insert or update of estado on public.eventos
    for each row execute function public.sincronizar_completada_en();

drop trigger if exists trg_eventos_actualizado on public.eventos;
create trigger trg_eventos_actualizado
    before update on public.eventos
    for each row execute function public.tocar_actualizado_en();


-- ---------------------------------------------------------------------
-- CONTACTOS: directorio en 4 categorías
-- ---------------------------------------------------------------------
create table if not exists public.contactos (
    id              uuid        primary key default gen_random_uuid(),
    user_id         uuid        not null default auth.uid()
                                references auth.users (id) on delete cascade,
    nombre          text        not null check (btrim(nombre) <> '' and char_length(nombre) <= 120),
    telefono        text        not null check (btrim(telefono) <> '' and char_length(telefono) <= 30),
    categoria       public.categoria_contacto not null default 'generales',
    notas           text,
    creado_en       timestamptz not null default now(),
    actualizado_en  timestamptz not null default now(),
    constraint uq_contactos_id_user unique (id, user_id)
);

create index if not exists idx_contactos_user_categoria
    on public.contactos (user_id, categoria, lower(nombre));

drop trigger if exists trg_contactos_actualizado on public.contactos;
create trigger trg_contactos_actualizado
    before update on public.contactos
    for each row execute function public.tocar_actualizado_en();


-- ---------------------------------------------------------------------
-- CUMPLEAÑOS: recurrencia anual. Puede ligarse a un contacto.
-- ---------------------------------------------------------------------
create table if not exists public.cumpleanos (
    id                 uuid        primary key default gen_random_uuid(),
    user_id            uuid        not null default auth.uid()
                                   references auth.users (id) on delete cascade,
    nombre             text        not null check (btrim(nombre) <> '' and char_length(nombre) <= 120),
    fecha_nacimiento   date        not null,
    -- FALSE cuando no sabes el año: se muestra sin edad
    anio_conocido      boolean     not null default true,
    contacto_id        uuid,
    notas              text,
    ultimo_aviso_anio  smallint,
    creado_en          timestamptz not null default now(),
    actualizado_en     timestamptz not null default now(),

    -- Si se borra el contacto, el cumpleaños se conserva sin vínculo
    constraint fk_cumpleanos_contacto
        foreign key (contacto_id, user_id)
        references public.contactos (id, user_id)
        on delete set null (contacto_id)
);

create index if not exists idx_cumpleanos_user on public.cumpleanos (user_id);

drop trigger if exists trg_cumpleanos_actualizado on public.cumpleanos;
create trigger trg_cumpleanos_actualizado
    before update on public.cumpleanos
    for each row execute function public.tocar_actualizado_en();


-- ---------------------------------------------------------------------
-- TARJETAS: recurrencia mensual (día de corte + fecha límite de pago)
-- ---------------------------------------------------------------------
create table if not exists public.tarjetas (
    id                  uuid        primary key default gen_random_uuid(),
    user_id             uuid        not null default auth.uid()
                                    references auth.users (id) on delete cascade,
    nombre              text        not null check (btrim(nombre) <> '' and char_length(nombre) <= 100),
    -- 29, 30 o 31 en meses más cortos se ajustan al último día del mes
    dia_corte           smallint    not null check (dia_corte between 1 and 31),
    -- Se usa UNA de las dos: días de gracia tras el corte, o día fijo de pago
    dias_gracia         smallint    check (dias_gracia between 1 and 60),
    dia_limite_pago     smallint    check (dia_limite_pago between 1 and 31),
    activa              boolean     not null default true,
    notas               text,
    ultimo_aviso_corte  date,
    ultimo_aviso_pago   date,
    creado_en           timestamptz not null default now(),
    actualizado_en      timestamptz not null default now(),

    constraint chk_tarjetas_pago check ((dias_gracia is null) <> (dia_limite_pago is null)),
    constraint uq_tarjetas_id_user unique (id, user_id)
);

-- Krono solo guarda un alias de la tarjeta ("BBVA Azul", "Visa terminación 1234").
-- Rechaza en nombre y notas: 5+ dígitos seguidos (aunque lleven espacios,
-- puntos o guiones), fechas de vencimiento tipo 08/27 y palabras como CVV o NIP.
-- La app hace la misma revisión antes de enviar (src/features/tarjetas/datosSensibles.ts).
alter table public.tarjetas drop constraint if exists chk_tarjetas_sin_datos_sensibles;
alter table public.tarjetas add constraint chk_tarjetas_sin_datos_sensibles check (
    (nombre || ' ' || coalesce(notas, '')) !~ '[0-9]([[:space:].-]?[0-9]){4,}'
    and (nombre || ' ' || coalesce(notas, '')) !~ '(^|[^0-9])(0[1-9]|1[0-2]) ?[/-] ?([0-9]{4}|[0-9]{2})([^0-9]|$)'
    and (nombre || ' ' || coalesce(notas, '')) !~* '\m(cvv|cvc|cv2|nip|pin|password|token)\M'
) not valid;

drop trigger if exists trg_tarjetas_actualizado on public.tarjetas;
create trigger trg_tarjetas_actualizado
    before update on public.tarjetas
    for each row execute function public.tocar_actualizado_en();


-- ---------------------------------------------------------------------
-- GASTOS por tarjeta. Total del periodo =
--   SUM(monto) WHERE fecha > corte_anterior AND fecha <= corte_actual
-- ---------------------------------------------------------------------
create table if not exists public.gastos (
    id              uuid          primary key default gen_random_uuid(),
    user_id         uuid          not null default auth.uid()
                                  references auth.users (id) on delete cascade,
    tarjeta_id      uuid          not null,
    concepto        text          not null check (btrim(concepto) <> '' and char_length(concepto) <= 150),
    -- Negativo = devolución o bonificación
    monto           numeric(12,2) not null check (monto <> 0),
    fecha           date          not null,
    notas           text,
    creado_en       timestamptz   not null default now(),
    actualizado_en  timestamptz   not null default now(),

    constraint fk_gastos_tarjeta
        foreign key (tarjeta_id, user_id)
        references public.tarjetas (id, user_id)
        on delete cascade
);

create index if not exists idx_gastos_tarjeta_fecha on public.gastos (tarjeta_id, fecha);

drop trigger if exists trg_gastos_actualizado on public.gastos;
create trigger trg_gastos_actualizado
    before update on public.gastos
    for each row execute function public.tocar_actualizado_en();


-- ---------------------------------------------------------------------
-- HÁBITOS: la constancia. Un hábito se cumple de dos formas:
--   * con registros manuales (cantidad >= meta_diaria), o
--   * automáticamente, con minutos de enfoque vinculados
--     (minutos >= minutos_enfoque_meta), si esa meta está definida.
-- ---------------------------------------------------------------------
create table if not exists public.habitos (
    id                    uuid        primary key default gen_random_uuid(),
    user_id               uuid        not null default auth.uid()
                                      references auth.users (id) on delete cascade,
    nombre                text        not null check (btrim(nombre) <> '' and char_length(nombre) <= 100),
    descripcion           text,
    contexto              public.contexto,
    -- Días programados: 0 = domingo … 6 = sábado
    dias_semana           smallint[]  not null default '{0,1,2,3,4,5,6}'
                                      check (cardinality(dias_semana) between 1 and 7
                                             and dias_semana <@ '{0,1,2,3,4,5,6}'::smallint[]),
    meta_diaria           smallint    not null default 1 check (meta_diaria between 1 and 100),
    minutos_enfoque_meta  smallint    check (minutos_enfoque_meta between 1 and 600),
    archivado             boolean     not null default false,
    creado_en             timestamptz not null default now(),
    actualizado_en        timestamptz not null default now(),
    constraint uq_habitos_id_user unique (id, user_id)
);

create index if not exists idx_habitos_user on public.habitos (user_id) where not archivado;

drop trigger if exists trg_habitos_actualizado on public.habitos;
create trigger trg_habitos_actualizado
    before update on public.habitos
    for each row execute function public.tocar_actualizado_en();


-- Un registro por hábito y día; cantidad acumula las veces de ese día
create table if not exists public.registros_habito (
    id          uuid        primary key default gen_random_uuid(),
    user_id     uuid        not null default auth.uid()
                            references auth.users (id) on delete cascade,
    habito_id   uuid        not null,
    fecha       date        not null,
    cantidad    smallint    not null default 1 check (cantidad between 1 and 100),
    nota        text,
    creado_en   timestamptz not null default now(),

    constraint uq_registros_habito_dia unique (habito_id, fecha),
    constraint fk_registros_habito
        foreign key (habito_id, user_id)
        references public.habitos (id, user_id)
        on delete cascade
);

create index if not exists idx_registros_user_fecha on public.registros_habito (user_id, fecha);


-- ---------------------------------------------------------------------
-- SESIONES DE ENFOQUE (Pomodoro). Se vinculan a un evento de Krono o a
-- un hábito. Si se borra el evento o el hábito, la sesión se conserva
-- (cuenta para la constancia) pero pierde el vínculo.
-- ---------------------------------------------------------------------
create table if not exists public.sesiones_enfoque (
    id                  uuid        primary key default gen_random_uuid(),
    user_id             uuid        not null default auth.uid()
                                    references auth.users (id) on delete cascade,
    tipo                public.tipo_sesion not null default 'enfoque',
    evento_id           uuid,
    habito_id           uuid,
    inicio              timestamptz not null,
    fin                 timestamptz not null,
    segundos_planeados  integer     not null check (segundos_planeados between 60 and 14400),
    -- Tiempo efectivo, sin pausas
    segundos_reales     integer     not null check (segundos_reales between 0 and 14400),
    -- TRUE si el temporizador llegó a cero; FALSE si se terminó antes
    completada          boolean     not null default false,
    nota                text,
    creado_en           timestamptz not null default now(),

    constraint chk_sesiones_rango check (fin >= inicio),
    -- Solo los enfoques se vinculan; los descansos no
    constraint chk_sesiones_vinculo
        check (tipo = 'enfoque' or (evento_id is null and habito_id is null)),
    constraint fk_sesiones_evento
        foreign key (evento_id, user_id)
        references public.eventos (id, user_id)
        on delete set null (evento_id),
    constraint fk_sesiones_habito
        foreign key (habito_id, user_id)
        references public.habitos (id, user_id)
        on delete set null (habito_id)
);

create index if not exists idx_sesiones_user_inicio on public.sesiones_enfoque (user_id, inicio desc);
create index if not exists idx_sesiones_evento on public.sesiones_enfoque (evento_id) where evento_id is not null;
create index if not exists idx_sesiones_habito on public.sesiones_enfoque (habito_id) where habito_id is not null;


-- ---------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- Cada usuario ve y modifica solo sus filas. anon no tiene acceso.
-- ---------------------------------------------------------------------
alter table public.perfiles enable row level security;

drop policy if exists perfiles_select on public.perfiles;
create policy perfiles_select on public.perfiles
    for select to authenticated using ((select auth.uid()) = id);

drop policy if exists perfiles_update on public.perfiles;
create policy perfiles_update on public.perfiles
    for update to authenticated
    using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- El resto de las tablas comparte el mismo patrón por user_id
do $$
declare
    t text;
begin
    foreach t in array array[
        'eventos', 'contactos', 'cumpleanos', 'tarjetas', 'gastos',
        'habitos', 'registros_habito', 'sesiones_enfoque'
    ] loop
        execute format('alter table public.%I enable row level security', t);

        execute format('drop policy if exists %I on public.%I', t || '_select', t);
        execute format(
            'create policy %I on public.%I for select to authenticated
                 using ((select auth.uid()) = user_id)', t || '_select', t);

        execute format('drop policy if exists %I on public.%I', t || '_insert', t);
        execute format(
            'create policy %I on public.%I for insert to authenticated
                 with check ((select auth.uid()) = user_id)', t || '_insert', t);

        execute format('drop policy if exists %I on public.%I', t || '_update', t);
        execute format(
            'create policy %I on public.%I for update to authenticated
                 using ((select auth.uid()) = user_id)
                 with check ((select auth.uid()) = user_id)', t || '_update', t);

        execute format('drop policy if exists %I on public.%I', t || '_delete', t);
        execute format(
            'create policy %I on public.%I for delete to authenticated
                 using ((select auth.uid()) = user_id)', t || '_delete', t);
    end loop;
end $$;


-- ---------------------------------------------------------------------
-- VISTAS (security_invoker: aplican el RLS de quien consulta)
-- ---------------------------------------------------------------------

-- Tiempo enfocado acumulado por evento: "3 Pomodoros · 1 h 15 min"
create or replace view public.v_enfoque_por_evento
with (security_invoker = true) as
select
    s.evento_id,
    s.user_id,
    count(*) filter (where s.completada)::int as pomodoros,
    coalesce(sum(s.segundos_reales), 0)::int  as segundos
from public.sesiones_enfoque s
where s.tipo = 'enfoque' and s.evento_id is not null
group by s.evento_id, s.user_id;

-- Avance de cada hábito por día: registros manuales + minutos de enfoque
create or replace view public.v_avance_habitos
with (security_invoker = true) as
with enfoque as (
    select
        s.habito_id,
        (s.inicio at time zone coalesce(p.zona_horaria, 'UTC'))::date as fecha,
        sum(s.segundos_reales) / 60 as minutos
    from public.sesiones_enfoque s
    left join public.perfiles p on p.id = s.user_id
    where s.tipo = 'enfoque' and s.habito_id is not null
    group by 1, 2
),
dias as (
    -- Un día cuenta si tiene registro manual, enfoque, o ambos
    select
        coalesce(r.habito_id, e.habito_id) as habito_id,
        coalesce(r.fecha, e.fecha)         as fecha,
        coalesce(r.cantidad, 0)            as cantidad,
        coalesce(e.minutos, 0)             as minutos
    from public.registros_habito r
    full join enfoque e on e.habito_id = r.habito_id and e.fecha = r.fecha
)
select
    h.id                 as habito_id,
    h.user_id,
    d.fecha,
    d.cantidad::int      as cantidad,
    d.minutos::int       as minutos_enfoque,
    (d.cantidad >= h.meta_diaria
        or (h.minutos_enfoque_meta is not null and d.minutos >= h.minutos_enfoque_meta)) as cumplido
from dias d
join public.habitos h on h.id = d.habito_id;

-- Constancia diaria: lo que se ve en el mapa de calor
create or replace view public.v_constancia_diaria
with (security_invoker = true) as
with dias as (
    select
        s.user_id,
        (s.inicio at time zone coalesce(p.zona_horaria, 'UTC'))::date as fecha,
        (s.segundos_reales / 60)::int as minutos,
        1 as sesiones, 0 as tareas, 0 as habitos
    from public.sesiones_enfoque s
    left join public.perfiles p on p.id = s.user_id
    where s.tipo = 'enfoque'
    union all
    select
        e.user_id,
        (e.completada_en at time zone coalesce(p.zona_horaria, 'UTC'))::date,
        0, 0, 1, 0
    from public.eventos e
    left join public.perfiles p on p.id = e.user_id
    where e.estado = 'completada' and e.completada_en is not null
    union all
    select a.user_id, a.fecha, 0, 0, 0, 1
    from public.v_avance_habitos a
    where a.cumplido
)
select
    user_id,
    fecha,
    sum(minutos)::int  as minutos_enfoque,
    sum(sesiones)::int as sesiones_enfoque,
    sum(tareas)::int   as tareas_completadas,
    sum(habitos)::int  as habitos_cumplidos
from dias
group by user_id, fecha;


-- ---------------------------------------------------------------------
-- DATOS DE EJEMPLO (opcional): la app ofrece cargarlos cuando la cuenta
-- está vacía. Inserta solo para el usuario que llama.
-- ---------------------------------------------------------------------
create or replace function public.cargar_datos_demo()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
    v_tarjeta  uuid;
    v_contacto uuid;
    v_habito   uuid;
    v_evento   uuid;
begin
    if auth.uid() is null then
        raise exception 'Necesitas iniciar sesión';
    end if;

    insert into public.eventos (tipo, titulo, notas, fecha, hora, contexto, prioridad, estado, alarma_activa, pomodoros_estimados) values
        ('tarea', 'Pagar predial',            'Vence hoy en ventanilla',       current_date,     null,    null,      'alta',  'por_hacer',   false, null),
        ('junta', 'Junta de equipo',          'Revisión semanal del proyecto', current_date,     '10:00', 'trabajo', 'media', 'por_hacer',   true,  null),
        ('tarea', 'Comprar regalo para mamá', null,                            current_date + 2, null,    null,      'media', 'por_hacer',   false, null),
        ('junta', 'Cena de cumpleaños',       'Restaurante del centro',        current_date + 2, '20:30', 'amigos',  'baja',  'por_hacer',   true,  null),
        ('tarea', 'Renovar licencia',         'Llevar comprobante de domicilio', current_date + 5, null,  null,      'alta',  'por_hacer',   false, null),
        ('tarea', 'Organizar fotos del viaje', null,                           null,             null,    null,      'baja',  'por_hacer',   false, 2);

    insert into public.eventos (tipo, titulo, fecha, contexto, prioridad, estado, pomodoros_estimados)
    values ('tarea', 'Preparar presentación trimestral', current_date + 3, 'trabajo', 'alta', 'en_progreso', 4)
    returning id into v_evento;

    insert into public.sesiones_enfoque (tipo, evento_id, inicio, fin, segundos_planeados, segundos_reales, completada) values
        ('enfoque', v_evento, now() - interval '1 day 2 hours', now() - interval '1 day 95 minutes', 1500, 1500, true),
        ('enfoque', v_evento, now() - interval '3 hours',       now() - interval '155 minutes',     1500, 1500, true);

    insert into public.contactos (nombre, telefono, categoria) values
        ('Ana López',          '33 1234 5678', 'amigos'),
        ('Plomería Martínez',  '33 8765 4321', 'generales'),
        ('Oficina',            '33 3000 1000', 'trabajo');

    insert into public.contactos (nombre, telefono, categoria)
    values ('Carlos Ruiz', '33 5555 0101', 'casa')
    returning id into v_contacto;

    insert into public.cumpleanos (nombre, fecha_nacimiento, anio_conocido, contacto_id) values
        ('Carlos Ruiz', (current_date + 5 - interval '41 years')::date, true,  v_contacto),
        ('Lucía',       (current_date + 9 - interval '25 years')::date, false, null);

    insert into public.tarjetas (nombre, dia_corte, dias_gracia)
    values ('Banco Azul', extract(day from current_date + 4)::smallint, 20)
    returning id into v_tarjeta;

    insert into public.tarjetas (nombre, dia_corte, dia_limite_pago) values ('Tarjeta Oro', 15, 5);

    insert into public.gastos (tarjeta_id, concepto, monto, fecha) values
        (v_tarjeta, 'Supermercado',       1240.50, current_date - 6),
        (v_tarjeta, 'Gasolina',            850.00, current_date - 3),
        (v_tarjeta, 'Devolución tienda',  -320.00, current_date - 1);

    insert into public.habitos (nombre, descripcion, minutos_enfoque_meta)
    values ('Leer', '30 minutos de lectura enfocada', 30)
    returning id into v_habito;

    insert into public.habitos (nombre, descripcion, dias_semana, meta_diaria)
    values ('Ejercicio', 'Salir a correr o ir al gimnasio', '{1,3,5}', 1);

    insert into public.registros_habito (habito_id, fecha, cantidad)
    select v_habito, current_date - g, 1 from generate_series(1, 4) g;
end;
$$;
