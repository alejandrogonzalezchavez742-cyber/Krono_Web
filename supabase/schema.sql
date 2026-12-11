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
    hora_avisos             time        not null default '07:00',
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
    -- Recortado: un nombre largo no debe impedir el registro
    insert into public.perfiles (id, nombre)
    values (new.id, left(nullif(btrim(new.raw_user_meta_data ->> 'nombre'), ''), 120))
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists trg_auth_nuevo_usuario on auth.users;
create trigger trg_auth_nuevo_usuario
    after insert on auth.users
    for each row execute function public.crear_perfil_nuevo_usuario();

-- Cuentas creadas antes de este trigger
insert into public.perfiles (id)
select id from auth.users
on conflict (id) do nothing;

-- Una zona horaria inválida haría fallar las vistas de constancia
create or replace function public.validar_zona_horaria()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    perform now() at time zone new.zona_horaria;
    return new;
exception when others then
    raise exception 'Zona horaria no válida: %', new.zona_horaria;
end;
$$;

drop trigger if exists trg_perfiles_zona on public.perfiles;
create trigger trg_perfiles_zona
    before insert or update of zona_horaria on public.perfiles
    for each row execute function public.validar_zona_horaria();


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
        -- Solo se ocultan tarjetas completadas
        new.oculta := false;
    end if;
    -- Las juntas no viven en tableros
    if new.tipo = 'junta' then
        new.tablero_id := null;
    end if;
    -- Si cambia la fecha u hora límite, sus avisos vuelven a sonar
    if tg_op = 'UPDATE' and (new.fecha, new.hora) is distinct from (old.fecha, old.hora) then
        new.alarma_notificada_en := null;
        new.aviso_previo_en := null;
    end if;
    return new;
end;
$$;

drop trigger if exists trg_eventos_completada on public.eventos;
create trigger trg_eventos_completada
    before insert or update on public.eventos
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
-- Una fila con tipo = 'persona' es alguien a quien le debo: solo tiene día
-- de pago, que se guarda en dia_corte (el pago cae ese mismo día).
-- ---------------------------------------------------------------------
create table if not exists public.tarjetas (
    id                  uuid        primary key default gen_random_uuid(),
    user_id             uuid        not null default auth.uid()
                                    references auth.users (id) on delete cascade,
    nombre              text        not null check (btrim(nombre) <> '' and char_length(nombre) <= 100),
    tipo                text        not null default 'tarjeta' check (tipo in ('tarjeta', 'persona')),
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

    constraint uq_tarjetas_id_user unique (id, user_id)
);

-- Bases creadas antes de existir las personas
alter table public.tarjetas
    add column if not exists tipo text not null default 'tarjeta' check (tipo in ('tarjeta', 'persona'));

-- Una tarjeta usa UNA regla de pago (días de gracia o día fijo); una persona, ninguna
alter table public.tarjetas drop constraint if exists chk_tarjetas_pago;
alter table public.tarjetas add constraint chk_tarjetas_pago check (
    case tipo
        when 'persona' then dias_gracia is null and dia_limite_pago is null
        else (dias_gracia is null) <> (dia_limite_pago is null)
    end
);

-- Krono solo guarda un alias de la tarjeta ("BBVA Azul", "Visa terminación 1234").
-- Rechaza, en el nombre y en las notas por separado:
--   * 10 o más dígitos casi seguidos (con espacios, guiones, puntos, comas,
--     diagonales o guiones bajos entre ellos): números de tarjeta o de cuenta.
--     Montos ("1,500.00") y fechas ("2026-03-01") no llegan a 10 dígitos.
--   * una fecha de vencimiento (08/27) junto a "vence", "exp", "valid"…
--   * palabras como CVV, NIP o PIN.
-- La app hace la misma revisión antes de enviar (src/features/tarjetas/datosSensibles.ts).
create or replace function public.texto_con_datos_sensibles(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
    select coalesce(
        p ~ '[0-9]([^0-9[:alpha:]]{0,3}[0-9]){9,}'
        or (p ~* '(venc|expir|caduc|valid|\mexp\M)'
            and p ~ '(^|[^0-9])(0?[1-9]|1[0-2]) ?[/-] ?([0-9]{4}|[0-9]{2})([^0-9]|$)')
        or p ~* '\m(cvv|cvc|cv2|nip|pin|password|token)\M',
        false);
$$;

alter table public.tarjetas drop constraint if exists chk_tarjetas_sin_datos_sensibles;
-- NOT VALID: no se revisan filas antiguas; si alguna incumple, la app pide corregirla al editarla
alter table public.tarjetas add constraint chk_tarjetas_sin_datos_sensibles check (
    not public.texto_con_datos_sensibles(nombre)
    and not public.texto_con_datos_sensibles(notas)
) not valid;

drop trigger if exists trg_tarjetas_actualizado on public.tarjetas;
create trigger trg_tarjetas_actualizado
    before update on public.tarjetas
    for each row execute function public.tocar_actualizado_en();


-- ---------------------------------------------------------------------
-- GASTOS por tarjeta. Total del periodo =
--   SUM(monto) de public.cargos WHERE fecha > corte_anterior AND fecha <= corte_actual
-- Una compra a meses (meses > 1) se reparte en mensualidades: ver public.cargos.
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
    -- 1 = de contado; 2-60 = a meses, un cargo por mes desde la compra
    meses           smallint      not null default 1 check (meses between 1 and 60),
    con_intereses   boolean       not null default false,
    -- Total a pagar con intereses (solo si con_intereses); sin intereses se reparte monto
    monto_total     numeric(12,2) check (monto_total > 0),
    notas           text,
    creado_en       timestamptz   not null default now(),
    actualizado_en  timestamptz   not null default now(),

    constraint fk_gastos_tarjeta
        foreign key (tarjeta_id, user_id)
        references public.tarjetas (id, user_id)
        on delete cascade
);

create index if not exists idx_gastos_tarjeta_fecha on public.gastos (tarjeta_id, fecha);

-- Bases creadas antes de existir las compras a meses
alter table public.gastos add column if not exists meses smallint not null default 1 check (meses between 1 and 60);
alter table public.gastos add column if not exists con_intereses boolean not null default false;
alter table public.gastos add column if not exists monto_total numeric(12,2) check (monto_total > 0);

-- A meses solo compras (no devoluciones); el total con intereses va solo con intereses
alter table public.gastos drop constraint if exists chk_gastos_meses;
alter table public.gastos add constraint chk_gastos_meses check (
    (meses = 1 or monto > 0)
    and (con_intereses = (monto_total is not null))
    and (not con_intereses or meses > 1)
);

-- Cada gasto repartido en sus cargos: uno si es de contado, uno por mes si es
-- a meses. El k-ésimo (desde 0) cae k meses después de la compra (29-31 se
-- ajustan al último día de los meses cortos) y los centavos que sobran del
-- reparto van en los primeros. Las mismas reglas que cargosDe() en
-- src/features/tarjetas/periodos.ts.
create or replace view public.cargos
with (security_invoker = true)
as
    select g.id                                         as gasto_id,
           g.user_id,
           g.tarjeta_id,
           (g.fecha + make_interval(months => k))::date as fecha,
           k + 1                                        as cuota,
           g.meses,
           ((c.centavos / g.meses + case when k < c.centavos % g.meses then 1 else 0 end) / 100.0)::numeric(12,2) as monto
    from public.gastos g
    cross join lateral (select round(coalesce(g.monto_total, g.monto) * 100)::bigint as centavos) c
    cross join lateral generate_series(0, g.meses - 1) as k;

revoke all on public.cargos from anon;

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
-- TABLEROS: cada tarea vive en un tablero Kanban. Un tablero se puede
-- marcar como "Proyecto terminado" y compartir completo.
-- ---------------------------------------------------------------------
create table if not exists public.tableros (
    id              uuid        primary key default gen_random_uuid(),
    user_id         uuid        not null default auth.uid()
                                references auth.users (id) on delete cascade,
    nombre          text        not null check (btrim(nombre) <> '' and char_length(nombre) <= 60),
    terminado       boolean     not null default false,
    terminado_en    timestamptz,
    creado_en       timestamptz not null default now(),
    actualizado_en  timestamptz not null default now(),
    constraint uq_tableros_id_user unique (id, user_id)
);

create index if not exists idx_tableros_user on public.tableros (user_id, terminado);

-- Papelera: un tablero eliminado se guarda 15 días y luego se borra solo
alter table public.tableros add column if not exists eliminado_en timestamptz;
create index if not exists idx_tableros_papelera on public.tableros (eliminado_en) where eliminado_en is not null;

drop trigger if exists trg_tableros_actualizado on public.tableros;
create trigger trg_tableros_actualizado
    before update on public.tableros
    for each row execute function public.tocar_actualizado_en();

-- Columnas nuevas de eventos (para bases creadas con versiones anteriores)
alter table public.eventos add column if not exists tablero_id uuid;
-- Solo las completadas se pueden ocultar del tablero
alter table public.eventos add column if not exists oculta boolean not null default false;
-- El enfoque es opcional: solo las tareas con esta casilla lo muestran
alter table public.eventos add column if not exists con_enfoque boolean not null default false;
-- Cuándo se mandó el aviso de "faltan 15 minutos" (se reinicia al cambiar la hora)
alter table public.eventos add column if not exists aviso_previo_en timestamptz;
-- Los Pomodoros estimados ya no se usan
alter table public.eventos drop column if exists pomodoros_estimados;

alter table public.eventos drop constraint if exists fk_eventos_tablero;
alter table public.eventos add constraint fk_eventos_tablero
    foreign key (tablero_id, user_id) references public.tableros (id, user_id) on delete cascade;

alter table public.eventos drop constraint if exists chk_eventos_oculta;
alter table public.eventos add constraint chk_eventos_oculta
    check (not oculta or estado = 'completada');

create index if not exists idx_eventos_tablero on public.eventos (tablero_id) where tablero_id is not null;

-- Migración: las tareas sin tablero pasan a "Mi tablero" de su dueño
insert into public.tableros (user_id, nombre)
select distinct e.user_id, 'Mi tablero'
from public.eventos e
where e.tipo = 'tarea' and e.tablero_id is null
  and not exists (select 1 from public.tableros t where t.user_id = e.user_id);

update public.eventos e
set tablero_id = (select t.id from public.tableros t where t.user_id = e.user_id order by t.creado_en limit 1)
where e.tipo = 'tarea' and e.tablero_id is null;

-- Toda tarea pertenece a un tablero; las juntas no
alter table public.eventos drop constraint if exists chk_eventos_tarea_tablero;
alter table public.eventos add constraint chk_eventos_tarea_tablero
    check (tipo <> 'tarea' or tablero_id is not null);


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
        'tableros', 'eventos', 'contactos', 'cumpleanos', 'tarjetas', 'gastos',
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
    v_casa     uuid;
    v_trabajo  uuid;
begin
    if auth.uid() is null then
        raise exception 'Necesitas iniciar sesión';
    end if;

    insert into public.tableros (nombre) values ('Casa') returning id into v_casa;
    insert into public.tableros (nombre) values ('Trabajo') returning id into v_trabajo;

    insert into public.eventos (tipo, tablero_id, titulo, notas, fecha, hora, contexto, prioridad, estado, alarma_activa, con_enfoque) values
        ('tarea', v_casa, 'Pagar predial',            'Vence hoy en ventanilla',         current_date,     '18:00', null,      'alta',  'por_hacer',  false, false),
        ('junta', null,   'Junta de equipo',          'Revisión semanal del proyecto',   current_date,     '10:00', 'trabajo', 'media', 'por_hacer',  true,  false),
        ('tarea', v_casa, 'Comprar regalo para mamá', null,                              current_date + 2, '19:00', null,      'media', 'por_hacer',  false, false),
        ('junta', null,   'Cena de cumpleaños',       'Restaurante del centro',          current_date + 2, '20:30', 'amigos',  'baja',  'por_hacer',  true,  false),
        ('tarea', v_casa, 'Renovar licencia',         'Llevar comprobante de domicilio', current_date + 5, '13:00', null,      'alta',  'por_hacer',  false, false),
        ('tarea', v_casa, 'Organizar fotos del viaje', null,                             current_date + 7, '20:00', null,      'baja',  'por_hacer',  false, true),
        ('tarea', v_trabajo, 'Enviar reporte mensual', null,                             current_date - 2, '17:00', 'trabajo', 'media', 'completada', false, false);

    insert into public.eventos (tipo, tablero_id, titulo, fecha, hora, contexto, prioridad, estado, con_enfoque)
    values ('tarea', v_trabajo, 'Preparar presentación trimestral', current_date + 3, '12:00', 'trabajo', 'alta', 'en_progreso', true)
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


-- =====================================================================
--  COMPARTIR ENTRE USUARIOS
--
--  Flujo:
--    1. El propietario comparte un cumpleaños, una tarjeta o un evento
--       con el correo de otra cuenta de Krono  → rpc compartir()
--    2. El destinatario lo acepta o lo rechaza   → rpc responder_compartido()
--    3. Lo aceptado se lee con                   → rpc recibidos()
--    4. El propietario puede quitarlo en cualquier momento (DELETE).
--
--  Las tablas de origen (eventos, tarjetas, gastos…) siguen siendo solo
--  del propietario: el destinatario nunca las lee directamente. recibidos()
--  devuelve únicamente los campos necesarios; de una tarjeta, los montos
--  solo si el propietario los incluyó, y solo como totales por día (sin
--  conceptos de gasto). Las notas del propietario no se comparten.
--
--  Todo cambio genera un aviso para la otra persona (tabla avisos).
-- =====================================================================

do $$ begin
    create type public.tipo_compartido as enum ('cumpleanos', 'tarjeta', 'evento', 'tablero');
exception when duplicate_object then null; end $$;

-- Bases creadas antes de que existieran los tableros compartidos.
-- Ojo: en la misma transacción el valor nuevo solo se usa como texto
-- (p_tipo::text = 'tablero'), por eso las funciones de abajo comparan así.
alter type public.tipo_compartido add value if not exists 'tablero';

do $$ begin
    create type public.estado_compartido as enum ('pendiente', 'aceptado', 'rechazado');
exception when duplicate_object then null; end $$;

do $$ begin
    create type public.tipo_aviso as enum (
        'compartido_nuevo', 'compartido_aceptado', 'compartido_rechazado',
        'compartido_quitado', 'nota_nueva', 'enfoque_terminado');
exception when duplicate_object then null; end $$;

-- Quien recibe un tablero puede mover sus tarjetas; el dueño recibe un aviso
alter type public.tipo_aviso add value if not exists 'tarea_movida';


create table if not exists public.compartidos (
    id                   uuid        primary key default gen_random_uuid(),
    propietario_id       uuid        not null default auth.uid()
                                     references auth.users (id) on delete cascade,
    destinatario_id      uuid        not null references auth.users (id) on delete cascade,
    -- Copias para mostrar sin exponer auth.users
    propietario_nombre   text        not null,
    destinatario_correo  text        not null,
    tipo                 public.tipo_compartido not null,
    recurso_id           uuid        not null,
    incluir_monto        boolean     not null default false,
    mensaje              text        check (char_length(mensaje) <= 140),
    estado               public.estado_compartido not null default 'pendiente',
    creado_en            timestamptz not null default now(),
    respondido_en        timestamptz,

    constraint chk_compartidos_no_a_si_mismo check (propietario_id <> destinatario_id),
    constraint chk_compartidos_monto_solo_tarjeta check (not incluir_monto or tipo = 'tarjeta'),
    constraint uq_compartidos unique (propietario_id, destinatario_id, tipo, recurso_id)
);

create index if not exists idx_compartidos_destinatario on public.compartidos (destinatario_id, estado);
create index if not exists idx_compartidos_recurso on public.compartidos (tipo, recurso_id);


-- Notas muy cortas que el destinatario deja en una tarea o junta compartida
create table if not exists public.notas_compartidas (
    id             uuid        primary key default gen_random_uuid(),
    compartido_id  uuid        not null references public.compartidos (id) on delete cascade,
    autor_id       uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    texto          text        not null check (btrim(texto) <> '' and char_length(texto) <= 140),
    creado_en      timestamptz not null default now()
);

create index if not exists idx_notas_compartido on public.notas_compartidas (compartido_id, creado_en);

-- En un tablero compartido, la nota va sobre una de sus tarjetas
alter table public.notas_compartidas add column if not exists evento_id uuid;
-- Nombre de quien la escribió: el dueño no puede leer perfiles ajenos
alter table public.notas_compartidas add column if not exists autor_nombre text;
create index if not exists idx_notas_evento on public.notas_compartidas (evento_id, creado_en) where evento_id is not null;


-- Bandeja de avisos. Solo los crean los triggers de abajo.
create table if not exists public.avisos (
    id             uuid        primary key default gen_random_uuid(),
    user_id        uuid        not null references auth.users (id) on delete cascade,
    tipo           public.tipo_aviso not null,
    texto          text        not null,
    compartido_id  uuid        references public.compartidos (id) on delete set null,
    leido          boolean     not null default false,
    creado_en      timestamptz not null default now()
);

create index if not exists idx_avisos_user on public.avisos (user_id, leido, creado_en desc);


-- El enfoque del destinatario en una tarea compartida
alter table public.sesiones_enfoque
    add column if not exists compartido_id uuid references public.compartidos (id) on delete set null;

-- En un tablero compartido, la tarjeta concreta (sin llave foránea: es de otra persona)
alter table public.sesiones_enfoque add column if not exists tarea_compartida_id uuid;

alter table public.sesiones_enfoque drop constraint if exists chk_sesiones_vinculo;
alter table public.sesiones_enfoque add constraint chk_sesiones_vinculo
    check (tipo = 'enfoque' or (evento_id is null and habito_id is null and compartido_id is null and tarea_compartida_id is null));
-- (Sin check que obligue compartido_id: al retirarse el envío queda en null y
-- la sesión debe conservarse. El trigger de abajo valida al insertar.)
alter table public.sesiones_enfoque drop constraint if exists chk_sesiones_tarea_compartida;

-- ¿La tarjeta sigue en ese tablero y visible? Quien recibe el tablero no puede
-- leer eventos ajenos (RLS), así que esto lo responde sin exponer nada más.
create or replace function public.tarea_en_tablero(p_evento uuid, p_tablero uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.eventos e
        join public.tableros b on b.id = e.tablero_id
        where e.id = p_evento and e.tablero_id = p_tablero and e.tipo = 'tarea' and not e.oculta
          and b.eliminado_en is null);
$$;

-- La usa la política de notas, que se evalúa como quien escribe: solo responde sí o no
revoke execute on function public.tarea_en_tablero(uuid, uuid) from public, anon;
grant execute on function public.tarea_en_tablero(uuid, uuid) to authenticated;


-- ---------------------------------------------------------------------
-- RLS de compartir
-- ---------------------------------------------------------------------
alter table public.compartidos enable row level security;
alter table public.notas_compartidas enable row level security;
alter table public.avisos enable row level security;

-- Ambas partes ven el registro; solo el propietario lo quita.
-- Crear y responder se hace por RPC, que valida todo.
drop policy if exists compartidos_select on public.compartidos;
create policy compartidos_select on public.compartidos
    for select to authenticated
    using ((select auth.uid()) in (propietario_id, destinatario_id));

drop policy if exists compartidos_delete on public.compartidos;
create policy compartidos_delete on public.compartidos
    for delete to authenticated
    using ((select auth.uid()) = propietario_id);

drop policy if exists notas_select on public.notas_compartidas;
create policy notas_select on public.notas_compartidas
    for select to authenticated
    using (exists (
        select 1 from public.compartidos c
        where c.id = compartido_id and (select auth.uid()) in (c.propietario_id, c.destinatario_id)));

-- Solo el destinatario escribe, en eventos aceptados
drop policy if exists notas_insert on public.notas_compartidas;
create policy notas_insert on public.notas_compartidas
    for insert to authenticated
    with check (
        autor_id = (select auth.uid())
        and exists (
            select 1 from public.compartidos c
            where c.id = compartido_id
              and c.destinatario_id = (select auth.uid())
              and c.estado = 'aceptado'
              and (
                  -- Tarea suelta: la nota va al envío
                  (c.tipo::text = 'evento' and evento_id is null)
                  -- Tablero: la nota va a una de sus tarjetas visibles
                  or (c.tipo::text = 'tablero' and evento_id is not null
                      and public.tarea_en_tablero(evento_id, c.recurso_id)))));

drop policy if exists notas_delete on public.notas_compartidas;
create policy notas_delete on public.notas_compartidas
    for delete to authenticated
    using (autor_id = (select auth.uid()));

drop policy if exists avisos_select on public.avisos;
create policy avisos_select on public.avisos
    for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists avisos_update on public.avisos;
create policy avisos_update on public.avisos
    for update to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists avisos_delete on public.avisos;
create policy avisos_delete on public.avisos
    for delete to authenticated using (user_id = (select auth.uid()));


-- ---------------------------------------------------------------------
-- Funciones auxiliares (security definer: leen datos de ambas partes,
-- por eso cada una filtra explícitamente y no se exponen por API)
-- ---------------------------------------------------------------------
create or replace function public.nombre_para_mostrar(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
    -- Sin nombre, la parte del correo antes de la @ (no el correo completo)
    select coalesce(nullif(btrim(p.nombre), ''), split_part(u.email, '@', 1), 'Alguien')
    from auth.users u
    left join public.perfiles p on p.id = u.id
    where u.id = p_user;
$$;

create or replace function public.titulo_recurso(p_tipo public.tipo_compartido, p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select case p_tipo::text
        when 'cumpleanos' then (select 'el cumpleaños de ' || nombre from public.cumpleanos where id = p_id)
        when 'tarjeta'    then (select 'los cortes de ' || nombre from public.tarjetas where id = p_id)
        when 'evento'     then (select '«' || titulo || '»' from public.eventos where id = p_id)
        when 'tablero'    then (select 'el tablero «' || nombre || '»' from public.tableros where id = p_id)
    end;
$$;

-- Inserta un aviso; si el usuario ya no existe (borrado en cascada), lo omite
create or replace function public.crear_aviso(p_user uuid, p_tipo public.tipo_aviso, p_texto text, p_compartido uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.avisos (user_id, tipo, texto, compartido_id)
    values (p_user, p_tipo, p_texto, p_compartido);
exception when foreign_key_violation then
    null;
end;
$$;

revoke execute on function public.nombre_para_mostrar(uuid) from public, anon, authenticated;
revoke execute on function public.titulo_recurso(public.tipo_compartido, uuid) from public, anon, authenticated;
revoke execute on function public.crear_aviso(uuid, public.tipo_aviso, text, uuid) from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- RPC: compartir, responder y leer lo recibido
-- ---------------------------------------------------------------------
create or replace function public.compartir(
    p_correo         text,
    p_tipo           public.tipo_compartido,
    p_recurso_id     uuid,
    p_incluir_monto  boolean default false,
    p_mensaje        text default null
)
returns public.compartidos
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_yo           uuid := auth.uid();
    v_destinatario uuid;
    v_propio       boolean;
    v_fila         public.compartidos;
begin
    if v_yo is null then
        raise exception 'Necesitas iniciar sesión';
    end if;

    select id into v_destinatario
    from auth.users
    where lower(email) = lower(btrim(p_correo))
      and email_confirmed_at is not null;

    if v_destinatario is null then
        raise exception 'No hay ninguna cuenta de Krono con ese correo';
    end if;
    if v_destinatario = v_yo then
        raise exception 'No puedes compartir contigo';
    end if;

    -- Solo se comparte lo propio
    v_propio := case p_tipo::text
        when 'cumpleanos' then exists (select 1 from public.cumpleanos where id = p_recurso_id and user_id = v_yo)
        when 'tarjeta'    then exists (select 1 from public.tarjetas   where id = p_recurso_id and user_id = v_yo)
        when 'evento'     then exists (select 1 from public.eventos    where id = p_recurso_id and user_id = v_yo)
        when 'tablero'    then exists (select 1 from public.tableros   where id = p_recurso_id and user_id = v_yo and eliminado_en is null)
    end;
    if not coalesce(v_propio, false) then
        raise exception 'No encontramos eso entre tus datos';
    end if;

    insert into public.compartidos as c (
        propietario_id, destinatario_id, propietario_nombre, destinatario_correo,
        tipo, recurso_id, incluir_monto, mensaje)
    values (
        v_yo, v_destinatario, public.nombre_para_mostrar(v_yo), lower(btrim(p_correo)),
        p_tipo, p_recurso_id, p_tipo = 'tarjeta' and coalesce(p_incluir_monto, false),
        nullif(btrim(p_mensaje), ''))
    -- Volver a compartir lo mismo actualiza montos y mensaje sin cambiar el
    -- estado. Si la otra persona lo rechazó, se puede reenviar después de 7 días.
    on conflict (propietario_id, destinatario_id, tipo, recurso_id) do update
        set incluir_monto = excluded.incluir_monto,
            mensaje       = excluded.mensaje,
            estado        = case when c.estado = 'rechazado' then 'pendiente' else c.estado end,
            creado_en     = case when c.estado = 'rechazado' then now() else c.creado_en end,
            respondido_en = case when c.estado = 'rechazado' then null else c.respondido_en end
        where c.estado <> 'rechazado'
           or c.respondido_en < now() - interval '7 days'
    returning * into v_fila;

    if v_fila.id is null then
        raise exception 'Esa persona lo rechazó hace poco. Podrás volver a enviarlo en unos días.';
    end if;
    return v_fila;
end;
$$;

create or replace function public.responder_compartido(p_id uuid, p_aceptar boolean)
returns public.compartidos
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_fila public.compartidos;
begin
    if p_aceptar is null then
        raise exception 'Indica si lo aceptas o lo rechazas';
    end if;

    update public.compartidos
    set estado = case when p_aceptar then 'aceptado'::public.estado_compartido else 'rechazado' end,
        respondido_en = now()
    where id = p_id and destinatario_id = auth.uid()
      and (estado = 'pendiente' or (estado = 'aceptado' and not p_aceptar))
    returning * into v_fila;

    if v_fila.id is null then
        raise exception 'Ese envío ya no existe o ya lo respondiste';
    end if;
    return v_fila;
end;
$$;

-- Lo que me compartieron (pendiente o aceptado), con solo los campos necesarios
create or replace function public.recibidos()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(jsonb_agg(fila order by (fila ->> 'creado_en') desc), '[]'::jsonb)
    from (
        select jsonb_build_object(
            'id', c.id,
            'tipo', c.tipo,
            'estado', c.estado,
            'propietario_nombre', c.propietario_nombre,
            'mensaje', c.mensaje,
            'incluir_monto', c.incluir_monto,
            'creado_en', c.creado_en,
            'datos', case c.tipo::text
                when 'cumpleanos' then (
                    select jsonb_build_object(
                        'nombre', b.nombre,
                        'fecha_nacimiento', b.fecha_nacimiento,
                        'anio_conocido', b.anio_conocido)
                    from public.cumpleanos b where b.id = c.recurso_id)
                when 'tarjeta' then (
                    select jsonb_build_object(
                        'nombre', t.nombre,
                        'tipo', t.tipo,
                        'dia_corte', t.dia_corte,
                        'dias_gracia', t.dias_gracia,
                        'dia_limite_pago', t.dia_limite_pago,
                        'activa', t.activa,
                        -- Totales por día, sin conceptos: solo si se incluyeron montos.
                        -- Las compras a meses ya llegan repartidas en sus mensualidades.
                        'gastos_por_dia', case when c.incluir_monto then (
                            select coalesce(jsonb_agg(jsonb_build_object('fecha', g.fecha, 'monto', g.total)), '[]'::jsonb)
                            from (
                                select fecha, sum(monto) as total
                                from public.cargos
                                where tarjeta_id = t.id and fecha >= current_date - 500
                                group by fecha
                            ) g) end)
                    from public.tarjetas t where t.id = c.recurso_id)
                when 'evento' then (
                    select jsonb_build_object(
                        'id', e.id,
                        'titulo', e.titulo,
                        'tipo', e.tipo,
                        'fecha', e.fecha,
                        'hora', e.hora,
                        'contexto', e.contexto,
                        'prioridad', e.prioridad,
                        'estado', e.estado)
                    from public.eventos e where e.id = c.recurso_id)
                -- Tablero completo y siempre actualizado: sin notas ni tarjetas ocultas
                when 'tablero' then (
                    select jsonb_build_object(
                        'tablero_id', b.id,
                        'nombre', b.nombre,
                        'terminado', b.terminado,
                        'tareas', (
                            select coalesce(jsonb_agg(jsonb_build_object(
                                'id', e.id,
                                'titulo', e.titulo,
                                'fecha', e.fecha,
                                'hora', e.hora,
                                'contexto', e.contexto,
                                'prioridad', e.prioridad,
                                'estado', e.estado,
                                'con_enfoque', e.con_enfoque) order by e.fecha nulls last, e.titulo), '[]'::jsonb)
                            from public.eventos e
                            where e.tablero_id = b.id and not e.oculta))
                    from public.tableros b where b.id = c.recurso_id)
            end
        ) as fila
        from public.compartidos c
        where c.destinatario_id = auth.uid()
          and c.estado in ('pendiente', 'aceptado')
          -- Un tablero en la papelera deja de verse (vuelve si lo restauran),
          -- y también las tareas suyas que se compartieron sueltas
          and not (c.tipo::text = 'tablero' and exists (
              select 1 from public.tableros b where b.id = c.recurso_id and b.eliminado_en is not null))
          and not (c.tipo::text = 'evento' and exists (
              select 1 from public.eventos e join public.tableros b on b.id = e.tablero_id
              where e.id = c.recurso_id and b.eliminado_en is not null))
    ) s;
$$;

revoke execute on function public.compartir(text, public.tipo_compartido, uuid, boolean, text) from public, anon;
revoke execute on function public.responder_compartido(uuid, boolean) from public, anon;
revoke execute on function public.recibidos() from public, anon;
grant execute on function public.compartir(text, public.tipo_compartido, uuid, boolean, text) to authenticated;
grant execute on function public.responder_compartido(uuid, boolean) to authenticated;
grant execute on function public.recibidos() to authenticated;


-- ---------------------------------------------------------------------
-- Triggers: avisos para la otra persona
-- ---------------------------------------------------------------------
create or replace function public.avisar_compartido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_que text;
begin
    if tg_op = 'DELETE' then
        v_que := coalesce(public.titulo_recurso(old.tipo, old.recurso_id), 'algo');
        if old.estado <> 'rechazado' then
            perform public.crear_aviso(old.destinatario_id, 'compartido_quitado',
                old.propietario_nombre || ' dejó de compartir ' || v_que, null);
        end if;
        return old;
    end if;

    v_que := coalesce(public.titulo_recurso(new.tipo, new.recurso_id), 'algo');

    if new.estado = 'pendiente' and (tg_op = 'INSERT' or old.estado <> 'pendiente') then
        perform public.crear_aviso(new.destinatario_id, 'compartido_nuevo',
            new.propietario_nombre || ' te compartió ' || v_que, new.id);
    elsif tg_op = 'UPDATE' and new.estado <> old.estado then
        perform public.crear_aviso(new.propietario_id,
            case when new.estado = 'aceptado' then 'compartido_aceptado'::public.tipo_aviso else 'compartido_rechazado' end,
            public.nombre_para_mostrar(new.destinatario_id)
                || case when new.estado = 'aceptado' then ' aceptó ' else ' rechazó ' end || v_que,
            new.id);
    end if;
    return new;
end;
$$;

drop trigger if exists trg_compartidos_aviso on public.compartidos;
create trigger trg_compartidos_aviso
    after insert or update or delete on public.compartidos
    for each row execute function public.avisar_compartido();

create or replace function public.avisar_nota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    c public.compartidos;
begin
    select * into c from public.compartidos where id = new.compartido_id;
    perform public.crear_aviso(c.propietario_id, 'nota_nueva',
        new.autor_nombre || ' comentó en '
            || coalesce(
                case when new.evento_id is not null
                    then (select '«' || titulo || '»' from public.eventos where id = new.evento_id) end,
                public.titulo_recurso(c.tipo, c.recurso_id), 'una tarea')
            || ': ' || new.texto,
        c.id);
    return new;
end;
$$;

-- El nombre del autor lo pone la base de datos, no el navegador
create or replace function public.firmar_nota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    new.autor_nombre := coalesce(public.nombre_para_mostrar(new.autor_id), 'Alguien');
    return new;
end;
$$;

drop trigger if exists trg_notas_firmar on public.notas_compartidas;
create trigger trg_notas_firmar
    before insert on public.notas_compartidas
    for each row execute function public.firmar_nota();

update public.notas_compartidas set autor_nombre = coalesce(public.nombre_para_mostrar(autor_id), 'Alguien')
where autor_nombre is null;

drop trigger if exists trg_notas_aviso on public.notas_compartidas;
create trigger trg_notas_aviso
    after insert on public.notas_compartidas
    for each row execute function public.avisar_nota();

-- Valida el vínculo del enfoque y avisa al propietario cuando termina
create or replace function public.validar_enfoque_compartido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.compartido_id is not null and not exists (
        select 1 from public.compartidos c
        where c.id = new.compartido_id and c.destinatario_id = new.user_id and c.estado = 'aceptado'
          and ((c.tipo::text = 'evento' and new.tarea_compartida_id is null)
               or (c.tipo::text = 'tablero' and new.tarea_compartida_id is not null
                   and public.tarea_en_tablero(new.tarea_compartida_id, c.recurso_id)))
    ) then
        raise exception 'Solo puedes enfocarte en tareas que te compartieron y aceptaste';
    end if;
    return new;
end;
$$;

drop trigger if exists trg_sesiones_validar_compartido on public.sesiones_enfoque;
create trigger trg_sesiones_validar_compartido
    before insert or update of compartido_id, tarea_compartida_id on public.sesiones_enfoque
    for each row execute function public.validar_enfoque_compartido();

create or replace function public.avisar_enfoque_compartido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    c public.compartidos;
begin
    if new.compartido_id is null or new.tipo <> 'enfoque' then
        return new;
    end if;
    select * into c from public.compartidos where id = new.compartido_id;
    perform public.crear_aviso(c.propietario_id, 'enfoque_terminado',
        public.nombre_para_mostrar(new.user_id)
            || case when new.completada then ' terminó ' else ' trabajó ' end
            || greatest(1, round(new.segundos_reales / 60.0))::int || ' min de enfoque en '
            || coalesce(
                case when new.tarea_compartida_id is not null
                    then (select '«' || titulo || '»' from public.eventos where id = new.tarea_compartida_id) end,
                public.titulo_recurso(c.tipo, c.recurso_id), 'una tarea'),
        c.id);
    return new;
end;
$$;

drop trigger if exists trg_sesiones_aviso_compartido on public.sesiones_enfoque;
create trigger trg_sesiones_aviso_compartido
    after insert on public.sesiones_enfoque
    for each row execute function public.avisar_enfoque_compartido();

-- Al borrar el original, se retiran sus envíos (y se avisa al destinatario)
create or replace function public.retirar_compartidos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    delete from public.compartidos
    where tipo = tg_argv[0]::public.tipo_compartido and recurso_id = old.id;
    return old;
end;
$$;

drop trigger if exists trg_eventos_retirar_compartidos on public.eventos;
create trigger trg_eventos_retirar_compartidos
    before delete on public.eventos
    for each row execute function public.retirar_compartidos('evento');

drop trigger if exists trg_cumpleanos_retirar_compartidos on public.cumpleanos;
create trigger trg_cumpleanos_retirar_compartidos
    before delete on public.cumpleanos
    for each row execute function public.retirar_compartidos('cumpleanos');

drop trigger if exists trg_tableros_retirar_compartidos on public.tableros;
create trigger trg_tableros_retirar_compartidos
    before delete on public.tableros
    for each row execute function public.retirar_compartidos('tablero');

drop trigger if exists trg_tarjetas_retirar_compartidos on public.tarjetas;
create trigger trg_tarjetas_retirar_compartidos
    before delete on public.tarjetas
    for each row execute function public.retirar_compartidos('tarjeta');


-- =====================================================================
--  HISTORIAL DE TARJETAS: quién cambió qué y cuándo en cada tablero.
--  Lo llena un trigger, así que no depende de la app y no se puede
--  falsear desde el navegador. Lo leen el dueño del tablero y quienes
--  lo tienen compartido (aceptado).
-- =====================================================================

do $$ begin
    create type public.accion_tarea as enum (
        'creada', 'editada', 'movida', 'completada', 'reabierta', 'ocultada', 'mostrada', 'eliminada');
exception when duplicate_object then null; end $$;

create table if not exists public.historial_tareas (
    id            uuid        primary key default gen_random_uuid(),
    tablero_id    uuid        not null references public.tableros (id) on delete cascade,
    -- Sin llave foránea: el historial sobrevive a la tarea eliminada
    evento_id     uuid        not null,
    titulo        text        not null,
    autor_id      uuid        references auth.users (id) on delete set null,
    autor_nombre  text        not null,
    accion        public.accion_tarea not null,
    detalle       text,
    creado_en     timestamptz not null default now()
);

create index if not exists idx_historial_tablero on public.historial_tareas (tablero_id, creado_en desc);
create index if not exists idx_historial_evento on public.historial_tareas (evento_id, creado_en desc);

alter table public.historial_tareas enable row level security;

-- Quien recibe el tablero no puede leer eventos ajenos (RLS), así que esta
-- función dice, sin exponer nada más, si la tarjeta sigue existiendo y visible.
create or replace function public.tarea_visible_en_tablero(p_evento uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.eventos e
        where e.id = p_evento and not e.oculta
          and (e.user_id = auth.uid()
               or exists (
                   select 1 from public.compartidos c
                   where c.tipo::text = 'tablero' and c.recurso_id = e.tablero_id
                     and c.destinatario_id = auth.uid() and c.estado = 'aceptado')));
$$;

revoke execute on function public.tarea_visible_en_tablero(uuid) from public, anon;
grant execute on function public.tarea_visible_en_tablero(uuid) to authenticated;

drop policy if exists historial_select on public.historial_tareas;
create policy historial_select on public.historial_tareas
    for select to authenticated
    using (
        -- El dueño ve todo el historial
        exists (select 1 from public.tableros t where t.id = tablero_id and t.user_id = (select auth.uid()))
        -- Quien lo recibió, solo el de las tarjetas que hoy puede ver
        or (exists (
                select 1 from public.compartidos c
                where c.tipo::text = 'tablero' and c.recurso_id = tablero_id
                  and c.destinatario_id = (select auth.uid()) and c.estado = 'aceptado')
            and public.tarea_visible_en_tablero(evento_id)));

create or replace function public.registrar_historial_tarea()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_autor   uuid := auth.uid();
    v_nombre  text := coalesce(public.nombre_para_mostrar(auth.uid()), 'Sistema');
    v_campos  text[] := '{}';
    v_estado  text[] := array['Por hacer', 'En progreso', 'Completada'];
    f         public.eventos;
begin
    f := case when tg_op = 'DELETE' then old else new end;
    if f.tipo <> 'tarea' or f.tablero_id is null then
        return f;
    end if;

    if tg_op = 'INSERT' then
        insert into public.historial_tareas (tablero_id, evento_id, titulo, autor_id, autor_nombre, accion)
        values (new.tablero_id, new.id, new.titulo, v_autor, v_nombre, 'creada');
        return new;
    end if;

    if tg_op = 'DELETE' then
        -- Si se borra el tablero entero, su historial se va con él
        if exists (select 1 from public.tableros where id = old.tablero_id) then
            insert into public.historial_tareas (tablero_id, evento_id, titulo, autor_id, autor_nombre, accion)
            values (old.tablero_id, old.id, old.titulo, v_autor, v_nombre, 'eliminada');
        end if;
        return old;
    end if;

    -- UPDATE: un registro por tipo de cambio
    if new.estado <> old.estado then
        insert into public.historial_tareas (tablero_id, evento_id, titulo, autor_id, autor_nombre, accion, detalle)
        values (new.tablero_id, new.id, new.titulo, v_autor, v_nombre,
            case
                when new.estado = 'completada' then 'completada'::public.accion_tarea
                when old.estado = 'completada' then 'reabierta'
                else 'movida'
            end,
            v_estado[array_position(enum_range(null::public.estado_evento), old.estado)]
                || ' → ' || v_estado[array_position(enum_range(null::public.estado_evento), new.estado)]);
    end if;

    if new.oculta <> old.oculta and new.estado = old.estado then
        insert into public.historial_tareas (tablero_id, evento_id, titulo, autor_id, autor_nombre, accion)
        values (new.tablero_id, new.id, new.titulo, v_autor, v_nombre,
            case when new.oculta then 'ocultada'::public.accion_tarea else 'mostrada' end);
    end if;

    if new.titulo is distinct from old.titulo then v_campos := array_append(v_campos, 'título'); end if;
    if new.fecha is distinct from old.fecha or new.hora is distinct from old.hora then v_campos := array_append(v_campos, 'fecha límite'); end if;
    if new.prioridad is distinct from old.prioridad then v_campos := array_append(v_campos, 'prioridad'); end if;
    if new.contexto is distinct from old.contexto then v_campos := array_append(v_campos, 'contexto'); end if;
    if new.notas is distinct from old.notas then v_campos := array_append(v_campos, 'notas'); end if;
    if new.con_enfoque is distinct from old.con_enfoque then v_campos := array_append(v_campos, 'enfoque'); end if;
    if new.tablero_id is distinct from old.tablero_id then v_campos := array_append(v_campos, 'tablero'); end if;

    if cardinality(v_campos) > 0 then
        insert into public.historial_tareas (tablero_id, evento_id, titulo, autor_id, autor_nombre, accion, detalle)
        values (new.tablero_id, new.id, new.titulo, v_autor, v_nombre, 'editada', array_to_string(v_campos, ', '));
    end if;
    return new;
end;
$$;

revoke execute on function public.registrar_historial_tarea() from public, anon, authenticated;

drop trigger if exists trg_eventos_historial on public.eventos;
create trigger trg_eventos_historial
    after insert or update or delete on public.eventos
    for each row execute function public.registrar_historial_tarea();


-- =====================================================================
--  TABLEROS COMPARTIDOS: quien recibe un tablero puede mover sus
--  tarjetas entre columnas. Queda en el historial con su nombre y el
--  dueño recibe un aviso. Editar, ocultar y eliminar siguen siendo
--  solo del dueño.
-- =====================================================================

create or replace function public.mover_tarea_compartida(
    p_compartido  uuid,
    p_evento      uuid,
    p_estado      public.estado_evento
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    c        public.compartidos;
    v_tarea  public.eventos;
    v_nombre text[] := array['Por hacer', 'En progreso', 'Completada'];
begin
    if p_estado is null then
        raise exception 'Indica a qué columna va';
    end if;

    select * into c from public.compartidos
    where id = p_compartido and destinatario_id = auth.uid()
      and tipo::text = 'tablero' and estado = 'aceptado';
    if c.id is null then
        raise exception 'Ya no tienes acceso a ese tablero';
    end if;

    if exists (select 1 from public.tableros where id = c.recurso_id and eliminado_en is not null) then
        raise exception 'Ya no tienes acceso a ese tablero';
    end if;
    if exists (select 1 from public.tableros where id = c.recurso_id and terminado) then
        raise exception 'El proyecto ya está terminado: solo su dueño puede reabrirlo';
    end if;

    select * into v_tarea from public.eventos
    where id = p_evento and tablero_id = c.recurso_id and tipo = 'tarea' and not oculta
    for update;
    if v_tarea.id is null then
        raise exception 'Esa tarjeta ya no está en el tablero';
    end if;
    if v_tarea.estado = p_estado then
        return;
    end if;

    -- El trigger del historial registra el cambio con el nombre de quien lo hizo
    update public.eventos set estado = p_estado where id = p_evento;

    perform public.crear_aviso(c.propietario_id, 'tarea_movida'::text::public.tipo_aviso,
        public.nombre_para_mostrar(auth.uid()) || ' movió «' || v_tarea.titulo || '» a '
            || v_nombre[array_position(enum_range(null::public.estado_evento), p_estado)],
        c.id);
end;
$$;

revoke execute on function public.mover_tarea_compartida(uuid, uuid, public.estado_evento) from public, anon;
grant execute on function public.mover_tarea_compartida(uuid, uuid, public.estado_evento) to authenticated;


-- =====================================================================
--  PAPELERA DE TABLEROS: eliminar un tablero lo manda a la papelera.
--  Ahí se puede restaurar durante 15 días; después se borra de la base
--  de datos con sus tareas, su historial y sus envíos.
-- =====================================================================

-- Las tareas de un tablero en la papelera no se ven en ningún lado
-- (calendario, Hoy, alarmas, enfoque) hasta que se restaure
drop policy if exists eventos_select on public.eventos;
create policy eventos_select on public.eventos
    for select to authenticated
    using (
        (select auth.uid()) = user_id
        and (tablero_id is null or not exists (
            select 1 from public.tableros b where b.id = tablero_id and b.eliminado_en is not null)));

-- Avisa a quienes lo tenían compartido cuando va a la papelera o vuelve
create or replace function public.avisar_papelera_tablero()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    c public.compartidos;
begin
    if (old.eliminado_en is null) = (new.eliminado_en is null) then
        return new;
    end if;
    for c in
        select * from public.compartidos
        where tipo::text = 'tablero' and recurso_id = new.id and estado = 'aceptado'
    loop
        perform public.crear_aviso(c.destinatario_id, 'compartido_quitado',
            c.propietario_nombre
                || case when new.eliminado_en is null then ' restauró el tablero «' else ' eliminó el tablero «' end
                || new.nombre || '»',
            c.id);
    end loop;
    return new;
end;
$$;

drop trigger if exists trg_tableros_papelera on public.tableros;
create trigger trg_tableros_papelera
    after update of eliminado_en on public.tableros
    for each row execute function public.avisar_papelera_tablero();

-- Borra lo que lleva más de 15 días en la papelera (de todas las cuentas).
-- Solo la ejecuta el programador de tareas, no la API.
create or replace function public.vaciar_papelera()
returns integer
language sql
security definer
set search_path = ''
as $$
    with borrados as (
        delete from public.tableros
        where eliminado_en < now() - interval '15 days'
        returning 1)
    select count(*)::integer from borrados;
$$;

revoke execute on function public.vaciar_papelera() from public, anon, authenticated;

-- Programa la limpieza diaria (3:17 a. m., hora del servidor) con pg_cron.
-- Si pg_cron no está disponible, la app también borra al abrir el tablero
-- lo que ya venció de la propia cuenta.
do $$
begin
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('krono-vaciar-papelera', '17 3 * * *', 'select public.vaciar_papelera()');
exception when others then
    raise notice 'pg_cron no está disponible (%): la papelera se vaciará desde la app', sqlerrm;
end $$;


-- =====================================================================
--  RECORDATORIOS DE TARJETAS: 3 días antes del corte y de la fecha
--  límite de pago llega un aviso a la campana (y como notificación del
--  navegador). Les llega al dueño y a quien tenga la tarjeta compartida
--  (con el monto solo si se lo compartieron). Lo envía pg_cron cada hora,
--  a partir de la hora de avisos de cada persona, en su zona horaria.
-- =====================================================================

alter type public.tipo_aviso add value if not exists 'corte_proximo';
alter type public.tipo_aviso add value if not exists 'pago_proximo';

-- Qué recordatorio ya se mandó a quién, para no repetirlo
create table if not exists public.recordatorios_tarjeta (
    user_id     uuid        not null references auth.users (id) on delete cascade,
    tarjeta_id  uuid        not null references public.tarjetas (id) on delete cascade,
    tipo        text        not null check (tipo in ('corte', 'pago')),
    fecha       date        not null,
    enviado_en  timestamptz not null default now(),
    primary key (user_id, tarjeta_id, tipo, fecha)
);
-- Solo la usa el servidor: con RLS y sin políticas, nadie la lee por la API
alter table public.recordatorios_tarjeta enable row level security;

-- Las mismas reglas que src/features/tarjetas/periodos.ts
create or replace function public.corte_en(p_dia int, p_mes date)
returns date
language sql
immutable
set search_path = ''
as $$
    -- p_mes: cualquier día del mes; 29-31 se ajustan al último día de los meses cortos
    select (date_trunc('month', p_mes)::date
            + (least(p_dia, extract(day from date_trunc('month', p_mes) + interval '1 month - 1 day')::int) - 1));
$$;

create or replace function public.pago_de_corte(p_tarjeta public.tarjetas, p_corte date)
returns date
language sql
immutable
set search_path = ''
as $$
    select case
        -- A una persona se le paga el mismo día (su "corte" es su día de pago)
        when p_tarjeta.tipo = 'persona' then p_corte
        when p_tarjeta.dias_gracia is not null then p_corte + p_tarjeta.dias_gracia
        else public.corte_en(
            p_tarjeta.dia_limite_pago,
            (p_corte + case when p_tarjeta.dia_limite_pago <= p_tarjeta.dia_corte then interval '1 month' else interval '0' end)::date)
    end;
$$;

create or replace function public.avisar_tarjetas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    r          record;
    v_hoy      date;
    v_corte    date;
    v_anterior date;
    v_pago     date;
    v_dias     int;
    v_monto    numeric;
    v_cuando   text;
    v_total    text;
    v_meses    text[] := array['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
    v_enviados int := 0;
    v_es_hora  boolean;
    k          int;
begin
    for r in
        -- Mis tarjetas, y las que me compartieron y acepté
        select t, t.user_id as uid, true as con_monto, null::uuid as compartido, '' as de
        from public.tarjetas t
        where t.activa
        union all
        select t, c.destinatario_id, c.incluir_monto, c.id, ' (de ' || c.propietario_nombre || ')'
        from public.compartidos c
        join public.tarjetas t on t.id = c.recurso_id
        where c.tipo::text = 'tarjeta' and c.estado = 'aceptado' and t.activa
    loop
        -- Fecha y hora locales de quien recibe el aviso; antes de su hora de avisos, nada
        v_hoy := null;
        select (now() at time zone p.zona_horaria)::date,
               (now() at time zone p.zona_horaria)::time >= p.hora_avisos
        into v_hoy, v_es_hora
        from public.perfiles p where p.id = r.uid;
        continue when v_hoy is null or not v_es_hora;

        -- Próximo corte (hoy o después)
        v_corte := public.corte_en((r.t).dia_corte, v_hoy);
        if v_corte < v_hoy then
            v_corte := public.corte_en((r.t).dia_corte, (v_hoy + interval '1 month')::date);
        end if;

        -- Corte en los próximos 3 días (una persona no tiene corte: solo se avisa su pago)
        v_dias := v_corte - v_hoy;
        if v_dias <= 3 and (r.t).tipo <> 'persona' then
            v_anterior := public.corte_en((r.t).dia_corte, (v_corte - interval '1 month')::date);
            select coalesce(sum(monto), 0) into v_monto from public.cargos
            where tarjeta_id = (r.t).id and fecha > v_anterior and fecha <= v_corte;
            v_cuando := case v_dias when 0 then 'es hoy' when 1 then 'es mañana' else 'es en ' || v_dias || ' días' end;
            -- Sin gastos registrados no se muestra "$0.00"
            v_total := case when r.con_monto and v_monto <> 0 then '. Llevas ' || to_char(v_monto, 'FM$999,999,990.00') || ' en este periodo' else '' end;
            insert into public.recordatorios_tarjeta (user_id, tarjeta_id, tipo, fecha)
            values (r.uid, (r.t).id, 'corte', v_corte)
            on conflict do nothing;
            if found then
                perform public.crear_aviso(r.uid, 'corte_proximo'::text::public.tipo_aviso,
                    'El corte de ' || (r.t).nombre || r.de || ' ' || v_cuando
                        || ' (' || extract(day from v_corte) || ' ' || v_meses[extract(month from v_corte)] || ')' || v_total || '.',
                    r.compartido);
                v_enviados := v_enviados + 1;
            end if;
        end if;

        -- Fecha límite de pago en los próximos 3 días (puede venir de un corte de hasta 3 meses atrás)
        for k in 0..3 loop
            v_anterior := public.corte_en((r.t).dia_corte, (v_corte - make_interval(months => k))::date);
            -- Ese corte aún no llega. Una persona no tiene corte: su "corte" es el día de pago
            continue when v_anterior >= v_hoy and (r.t).tipo <> 'persona';
            v_pago := public.pago_de_corte(r.t, v_anterior);
            v_dias := v_pago - v_hoy;
            continue when v_dias < 0 or v_dias > 3;
            select coalesce(sum(monto), 0) into v_monto from public.cargos
            where tarjeta_id = (r.t).id
              and fecha > public.corte_en((r.t).dia_corte, (v_anterior - interval '1 month')::date)
              and fecha <= v_anterior;
            v_cuando := case
                when (r.t).tipo = 'persona' then
                    case v_dias when 0 then 'hoy le pagas' when 1 then 'mañana le pagas' else 'le pagas en ' || v_dias || ' días' end
                else
                    case v_dias when 0 then 'hoy es el último día para pagar' when 1 then 'mañana es el último día para pagar'
                    else 'quedan ' || v_dias || ' días para pagar' end
                end;
            v_total := case when r.con_monto and v_monto <> 0 then ': ' || to_char(v_monto, 'FM$999,999,990.00') else '' end;
            insert into public.recordatorios_tarjeta (user_id, tarjeta_id, tipo, fecha)
            values (r.uid, (r.t).id, 'pago', v_pago)
            on conflict do nothing;
            if found then
                perform public.crear_aviso(r.uid, 'pago_proximo'::text::public.tipo_aviso,
                    (r.t).nombre || r.de || ': ' || v_cuando
                        || ' (' || extract(day from v_pago) || ' ' || v_meses[extract(month from v_pago)] || ')' || v_total || '.',
                    r.compartido);
                v_enviados := v_enviados + 1;
            end if;
        end loop;
    end loop;

    -- Lo enviado hace más de un año ya no hace falta
    delete from public.recordatorios_tarjeta where enviado_en < now() - interval '400 days';
    return v_enviados;
end;
$$;

revoke execute on function public.avisar_tarjetas() from public, anon, authenticated;

do $$
begin
    perform cron.schedule('krono-avisar-tarjetas', '5 * * * *', 'select public.avisar_tarjetas()');
exception when others then
    raise notice 'pg_cron no está disponible (%): los recordatorios de tarjetas no se enviarán solos', sqlerrm;
end $$;


-- =====================================================================
--  AVISOS DE HORA LÍMITE: cuando llega la hora de una tarea o junta con
--  "Avisarme" activo, el servidor deja el aviso en la campana aunque
--  Krono esté cerrado. Si Krono está abierto, la app avisa primero (con
--  sonido) y marca la alarma, así que no se repite.
-- =====================================================================

alter type public.tipo_aviso add value if not exists 'tarea_vence';
alter type public.tipo_aviso add value if not exists 'tarea_por_vencer';
alter type public.tipo_aviso add value if not exists 'resumen_dia';

create or replace function public.avisar_vencimientos()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    r          record;
    v_meses    text[] := array['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
    v_enviados int := 0;
    v_min      int;
begin
    -- 15 minutos antes (o lo que falte, si se creó con menos margen)
    for r in
        update public.eventos e
        set aviso_previo_en = now()
        from public.perfiles p
        where p.id = e.user_id
          and e.alarma_activa and e.aviso_previo_en is null and e.alarma_notificada_en is null
          and e.estado <> 'completada'
          and e.fecha is not null and e.hora is not null
          and now() >= (e.fecha + e.hora) at time zone p.zona_horaria - interval '15 minutes'
          and now() <  (e.fecha + e.hora) at time zone p.zona_horaria
          and not exists (select 1 from public.tableros b where b.id = e.tablero_id and b.eliminado_en is not null)
        returning e.user_id, e.tipo, e.titulo, e.hora,
                  (e.fecha + e.hora) at time zone p.zona_horaria as cuando
    loop
        v_min := greatest(1, ceil(extract(epoch from r.cuando - now()) / 60))::int;
        perform public.crear_aviso(r.user_id, 'tarea_por_vencer'::text::public.tipo_aviso,
            case when r.tipo = 'junta' then '«' || r.titulo || '» empieza en ' else 'Faltan ' end
                || v_min || ' min' || case when r.tipo = 'junta' then '' else ' para la hora límite de «' || r.titulo || '»' end
                || ' (' || to_char(r.hora, 'HH24:MI') || ')',
            null);
        v_enviados := v_enviados + 1;
    end loop;

    -- Al llegar la hora
    for r in
        update public.eventos e
        set alarma_notificada_en = now()
        from public.perfiles p
        where p.id = e.user_id
          and e.alarma_activa and e.alarma_notificada_en is null
          and e.estado <> 'completada'
          and e.fecha is not null and e.hora is not null
          and (e.fecha + e.hora) at time zone p.zona_horaria <= now()
          -- Las de un tablero en la papelera no avisan
          and not exists (select 1 from public.tableros b where b.id = e.tablero_id and b.eliminado_en is not null)
        returning e.user_id, e.tipo, e.titulo, e.fecha, e.hora,
                  (e.fecha + e.hora) at time zone p.zona_horaria as cuando
    loop
        -- Lo que venció hace más de un día solo se marca, sin avisar
        continue when r.cuando < now() - interval '1 day';
        perform public.crear_aviso(r.user_id, 'tarea_vence'::text::public.tipo_aviso,
            case when r.tipo = 'junta' then 'Es hora de «' || r.titulo || '»'
                 else 'Llegó la hora límite de «' || r.titulo || '»' end
                || ' (' || extract(day from r.fecha) || ' ' || v_meses[extract(month from r.fecha)]
                || ', ' || to_char(r.hora, 'HH24:MI') || ')',
            null);
        v_enviados := v_enviados + 1;
    end loop;
    return v_enviados;
end;
$$;

revoke execute on function public.avisar_vencimientos() from public, anon, authenticated;

do $$
begin
    -- Cada minuto: el aviso de 15 minutos antes y la hora límite no pueden esperar
    perform cron.schedule('krono-avisar-vencimientos', '* * * * *', 'select public.avisar_vencimientos()');
exception when others then
    raise notice 'pg_cron no está disponible (%): las horas límite solo avisarán con Krono abierto', sqlerrm;
end $$;


-- =====================================================================
--  RESUMEN DEL DÍA: a la hora de avisos de cada persona (7:00 por
--  defecto, en su zona horaria) llega un aviso con lo que vence hoy,
--  las juntas, los cumpleaños y lo que quedó vencido sin terminar.
-- =====================================================================

alter table public.perfiles add column if not exists ultimo_resumen date;

-- Quienes conservaban el valor anterior por defecto (9:00) pasan a las 7:00
alter table public.perfiles alter column hora_avisos set default '07:00';
update public.perfiles set hora_avisos = '07:00' where hora_avisos = '09:00';

create or replace function public.avisar_resumen_diario()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    p          record;
    v_hoy      date;
    v_lista    text[];
    v_total    int;
    v_vencidas int;
    v_cumple   text[];
    v_texto    text;
    v_enviados int := 0;
begin
    for p in
        select id, zona_horaria from public.perfiles
        where (now() at time zone zona_horaria)::time >= hora_avisos
          and (ultimo_resumen is null or ultimo_resumen < (now() at time zone zona_horaria)::date)
    loop
        v_hoy := (now() at time zone p.zona_horaria)::date;
        -- Se marca aunque no haya nada: un resumen por día como máximo
        update public.perfiles set ultimo_resumen = v_hoy where id = p.id;

        select array_agg(case when e.tipo = 'junta' then 'junta ' else '' end || '«' || e.titulo || '»'
                         || coalesce(' ' || to_char(e.hora, 'HH24:MI'), '') order by e.hora nulls last),
               count(*)
        into v_lista, v_total
        from public.eventos e
        where e.user_id = p.id and e.fecha = v_hoy and e.estado <> 'completada'
          and not exists (select 1 from public.tableros b where b.id = e.tablero_id and b.eliminado_en is not null);

        select count(*) into v_vencidas
        from public.eventos e
        where e.user_id = p.id and e.tipo = 'tarea' and e.fecha < v_hoy and e.estado <> 'completada'
          and not exists (select 1 from public.tableros b where b.id = e.tablero_id and b.eliminado_en is not null);

        -- Cumpleaños de hoy (el 29 de febrero se celebra el 28 en años no bisiestos)
        select array_agg(c.nombre order by c.nombre) into v_cumple
        from public.cumpleanos c
        where extract(month from c.fecha_nacimiento) = extract(month from v_hoy)
          and (extract(day from c.fecha_nacimiento) = extract(day from v_hoy)
               or (extract(month from c.fecha_nacimiento) = 2 and extract(day from c.fecha_nacimiento) = 29
                   and extract(day from v_hoy) = 28
                   and extract(day from (date_trunc('month', v_hoy) + interval '1 month - 1 day')) = 28))
          and c.user_id = p.id;

        continue when coalesce(v_total, 0) = 0 and v_vencidas = 0 and v_cumple is null;

        v_texto := 'Buenos días. ';
        if v_total > 0 then
            v_texto := v_texto || 'Hoy: ' || array_to_string(v_lista[1:3], ', ')
                || case when v_total > 3 then ' y ' || (v_total - 3) || ' más' else '' end || '. ';
        else
            v_texto := v_texto || 'Hoy no vence nada. ';
        end if;
        if v_cumple is not null then
            v_texto := v_texto || 'Cumpleaños de ' || array_to_string(v_cumple, ', ') || '. ';
        end if;
        if v_vencidas > 0 then
            v_texto := v_texto || v_vencidas || case when v_vencidas = 1 then ' tarea vencida sigue pendiente.' else ' tareas vencidas siguen pendientes.' end;
        end if;

        perform public.crear_aviso(p.id, 'resumen_dia'::text::public.tipo_aviso, btrim(v_texto), null);
        v_enviados := v_enviados + 1;
    end loop;
    return v_enviados;
end;
$$;

revoke execute on function public.avisar_resumen_diario() from public, anon, authenticated;

do $$
begin
    perform cron.schedule('krono-resumen-diario', '*/5 * * * *', 'select public.avisar_resumen_diario()');
exception when others then
    raise notice 'pg_cron no está disponible (%): no habrá resumen diario', sqlerrm;
end $$;


-- =====================================================================
--  AVISOS POR CORREO (una sola cuenta)
--  Los avisos de la cuenta cuyo correo está en el Vault como
--  'krono_correo_destino' también se mandan por correo, con Gmail, desde
--  la Edge Function 'enviar-correos'. La contraseña de Gmail solo vive en
--  los secretos de las Edge Functions; aquí no aparece.
--
--  Configuración (una vez, fuera del repositorio):
--    select vault.create_secret('<correo>', 'krono_correo_destino');
--    select vault.create_secret('https://<proyecto>.supabase.co/functions/v1/enviar-correos', 'krono_url_correos');
--    select vault.create_secret('<llave publishable del proyecto>', 'krono_llave_publica');
--  El token que protege la función se genera solo, abajo.
-- =====================================================================

alter table public.avisos add column if not exists correo_enviado_en timestamptz;

-- Valor de un secreto del Vault (null si no existe o no hay Vault)
create or replace function public.secreto_krono(p_nombre text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v text;
begin
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using p_nombre;
    return v;
exception when others then
    return null;
end;
$$;

-- ¿El token que mandó quien llama es el del Vault?
create or replace function public.validar_token_correos(p_token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select p_token is not null and length(p_token) >= 32
       and p_token = public.secreto_krono('krono_token_correos');
$$;

-- Avisos de las últimas 2 horas de la cuenta destino que aún no salen por correo
create or replace function public.avisos_para_correo()
returns table (id uuid, tipo text, texto text, creado_en timestamptz, correo text)
language sql
stable
security definer
set search_path = ''
as $$
    select a.id, a.tipo::text, a.texto, a.creado_en, u.email
    from public.avisos a
    join auth.users u on u.id = a.user_id
    where lower(u.email) = lower(public.secreto_krono('krono_correo_destino'))
      and a.correo_enviado_en is null
      and a.creado_en > now() - interval '2 hours'
    order by a.creado_en
    limit 20;
$$;

create or replace function public.marcar_avisos_enviados(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
    update public.avisos set correo_enviado_en = now()
    where id = any (p_ids) and correo_enviado_en is null;
$$;

-- Solo las usa la Edge Function con la llave de servicio; nadie más
revoke execute on function public.secreto_krono(text) from public, anon, authenticated;
revoke execute on function public.validar_token_correos(text) from public, anon, authenticated;
revoke execute on function public.avisos_para_correo() from public, anon, authenticated;
revoke execute on function public.marcar_avisos_enviados(uuid[]) from public, anon, authenticated;
do $$
begin
    grant execute on function public.validar_token_correos(text) to service_role;
    grant execute on function public.avisos_para_correo() to service_role;
    grant execute on function public.marcar_avisos_enviados(uuid[]) to service_role;
exception when undefined_object then
    raise notice 'Sin rol service_role (base local de pruebas)';
end $$;

-- Llama a la Edge Function solo si hay algo pendiente
create or replace function public.disparar_correos()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_url   text := public.secreto_krono('krono_url_correos');
    v_token text := public.secreto_krono('krono_token_correos');
    -- La puerta de Supabase exige una llave en cada llamada; basta la pública
    v_llave text := public.secreto_krono('krono_llave_publica');
begin
    if v_url is null or v_token is null or not exists (select 1 from public.avisos_para_correo()) then
        return;
    end if;
    execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 20000)'
    using v_url,
          jsonb_build_object('Content-Type', 'application/json', 'x-krono-token', v_token)
              || case when v_llave is not null then jsonb_build_object('apikey', v_llave) else '{}'::jsonb end,
          '{}'::jsonb;
end;
$$;

revoke execute on function public.disparar_correos() from public, anon, authenticated;

do $$
begin
    create extension if not exists pg_net with schema extensions;
    -- Token aleatorio de 64 caracteres; se crea una vez y nunca sale del Vault
    if public.secreto_krono('krono_token_correos') is null then
        perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'krono_token_correos');
    end if;
    perform cron.schedule('krono-enviar-correos', '* * * * *', 'select public.disparar_correos()');
exception when others then
    raise notice 'Correos no configurados (%): faltan pg_net, Vault o pg_cron', sqlerrm;
end $$;
