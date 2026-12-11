# Krono Web

Plataforma de productividad personal: **calendario, tareas, enfoque y constancia** en una sola aplicación web.

Krono es el eje central: todo gira alrededor de lo que tienes que hacer y cuándo. El temporizador Pomodoro y los hábitos no son módulos aparte. Enriquecen ese flujo: el tiempo que te enfocas se suma a tus tareas, una tarea avanza sola por el tablero cuando empiezas a trabajar en ella, y cada día queda reflejado en tu mapa de constancia.

**Stack:** Vite · React 19 · TypeScript (estricto) · Tailwind CSS v4 · TanStack Query · Supabase (PostgreSQL + Auth + RLS)

---

## Contenido

- [Funciones](#funciones)
- [Arquitectura unificada](#arquitectura-unificada)
- [Modelo de datos](#modelo-de-datos)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Instalación en local](#instalación-en-local)
- [Avisos por correo](#avisos-por-correo-opcional-una-sola-cuenta)
- [Publicar en Netlify](#publicar-en-netlify)
- [Scripts](#scripts)
- [Decisiones técnicas](#decisiones-técnicas)
- [Roadmap](#roadmap)

---

## Funciones

### Hoy
La pantalla de inicio reúne lo que importa hoy: los eventos del día y las tareas vencidas, una **sugerencia de enfoque** (la tarea abierta más prioritaria y más próxima), los hábitos que tocan hoy y tu mapa de constancia.

### Calendario
- **Varios eventos el mismo día**, sin límite: tareas, juntas, cumpleaños, cortes y pagos.
- Las **prioritarias** (★) siempre aparecen primero; después las pendientes, por hora.
- **Juntas** con contexto (Trabajo, Casa o Amigos), fecha, hora y alarma.
- **Cumpleaños** que se repiten cada año y muestran la edad. Si no sabes el año, se guarda sin edad. El 29 de febrero cae el 28 en los años no bisiestos.
- **Cortes y fechas límite de pago** de cada tarjeta, marcados cada mes con el total acumulado del periodo.
- Cada categoría tiene su **marca**, un punto de color con su ícono. La misma marca se repite en la cuadrícula, el detalle del día, los próximos 15 días y la leyenda.
- Filtro por categoría y navegación con teclado: flechas, RePág/AvPág e Inicio.

### Tableros
- **Varios tableros**, uno por proyecto (Trabajo, Casa, Mudanza…), cada uno con tres columnas: **Por hacer**, **En progreso** y **Completada**.
- Un tablero se marca como **Proyecto terminado** (y se puede reabrir). Los terminados se agrupan aparte en el selector.
- Cada tarea tiene **fecha y hora límite** obligatorias. La tarjeta muestra la cuenta regresiva: «vence en 3 h», en ámbar cuando falta menos de un día y en rojo cuando ya venció.
- Las tarjetas se mueven arrastrando o con los botones ‹ › (accesibles con teclado), también en los tableros compartidos. Completar una tarea en el tablero la completa también en el calendario.
- Las tarjetas **completadas** se pueden **ocultar** (con «Mostrar ocultas» para verlas de nuevo) o **eliminar**.
- El **enfoque es opcional**: solo las tareas con «Usar enfoque» muestran el botón del temporizador y el tiempo enfocado.
- Un tablero se puede **compartir completo**: la otra persona lo ve siempre actualizado, sin tus notas ni las tarjetas ocultas, y puede mover sus tarjetas entre columnas, dejarles notas cortas y enfocarse en ellas. Crear, editar y eliminar sigue siendo solo del dueño; el historial dice quién hizo cada cambio.
- **Actividad: quién cambió qué.** Cada tarjeta muestra quién la tocó por última vez («Tú · hace 5 min») y el panel *Actividad* lista el historial del tablero: creó, editó (y qué campos), movió, completó, ocultó o eliminó. Lo registra un trigger, así que no se puede falsear desde el navegador.
- **Papelera.** Eliminar un tablero lo manda a la papelera: sus tareas dejan de verse en todos lados y quien lo tenía compartido deja de verlo. Se puede **restaurar durante 15 días**; después `pg_cron` lo borra de la base de datos con sus tareas, notas e historial.
- Búsqueda sin importar acentos y filtro por prioridad (alta, media o baja).

### Enfoque
- Temporizador con enfoque, descanso corto y descanso largo. Las duraciones por defecto se guardan en tu cuenta.
- **Duración libre:** antes de empezar escribes los minutos que quieras (de 1 a 240) o eliges un atajo (10, 15, 25, 45, 60, 90).
- **Se vincula a una tarea o a un hábito.** Al empezar, la tarea pasa a *En progreso*. Al terminar el Pomodoro, Krono pregunta si ya quedó lista.
- Sigue corriendo mientras navegas por la app: un mini temporizador en la barra superior y el tiempo en la pestaña del navegador.
- El tiempo se mide contra la hora de fin, así que no se atrasa si la pestaña pasa a segundo plano. Las pausas no cuentan.
- Sonidos generados con Web Audio y una notificación del sistema al terminar.

### Constancia
- **Hábitos** con días programados (por ejemplo, lunes, miércoles y viernes) y meta diaria (veces por día).
- Un hábito también puede cumplirse **con minutos de enfoque**: «Leer 30 min» se marca solo cuando sumas 30 minutos en el temporizador vinculado a él.
- **Rachas** que solo cuentan los días programados. Que hoy todavía no esté cumplido no rompe la racha.
- **Mapa de calor** de los últimos 6 meses. Mezcla minutos de enfoque, tareas completadas y hábitos cumplidos.

### Tarjetas y gastos
- Cada tarjeta guarda su **día de corte** y su fecha límite de pago, ya sea por **días de gracia** o por un **día fijo** del mes.
- Gastos individuales. Un monto negativo cuenta como **devolución**.
- **Compras a meses**, con o sin intereses: el precio (o el total con intereses) se reparte en mensualidades y cada una cuenta en el periodo que le toca.
- Total del periodo, con navegación entre periodos.
- **Recordatorios** 3 días antes del corte («El corte de Oro es en 2 días. Llevas $1,000.50») y de la fecha límite de pago, también para tarjetas compartidas (con el monto solo si se compartió).
- **Sin datos sensibles.** Cada tarjeta se guarda solo con un alias ("BBVA Azul", "Visa terminación 1234"). Al abrir Tarjetas aparece una alerta, el formulario lo recuerda en todo momento, y al guardar se bloquean números de tarjeta, CVV/NIP y fechas de vencimiento. La base de datos aplica la misma regla (`chk_tarjetas_sin_datos_sensibles`).

### Deudas: personas a las que les debo
- Para alguien que te presta dinero o su tarjeta: solo pide su **nombre y el día del mes en que le pagas**, sin corte ni fecha límite.
- Ese día le pagas lo comprado desde el pago anterior, más la mensualidad de lo que va a meses. En el calendario aparece «Pagar a …» con el total, y llega un recordatorio 3 días antes.
- Una tarjeta ya registrada se puede convertir en persona (o al revés) desde *Editar*.

### Directorio
- Contactos en 4 categorías: Trabajo, Casa, Amigos y Generales.
- Búsqueda por nombre, teléfono o nota, sin importar los acentos.
- Botones para **copiar** el número y para llamar.
- Desde un contacto se agrega su **cumpleaños**, que queda vinculado.

### Compartido
- Comparte un **cumpleaños**, los **cortes y pagos de una tarjeta**, una **tarea o junta** o un **tablero completo** con otra cuenta de Krono, escribiendo su correo.
- La otra persona recibe un aviso y lo **acepta o lo rechaza**. Lo aceptado aparece en su calendario y en Hoy con la insignia «De (nombre)».
- En **Enviados** ves a quién mandaste cada cosa y su estado (pendiente, aceptado o rechazado), y puedes **dejar de compartir** cuando quieras.
- En las tareas compartidas, quien las recibe puede dejar **notas muy cortas** (máximo 140 caracteres) y **enfocarse** en ellas con el temporizador. Al terminar, quien la compartió recibe un aviso, por ejemplo: «Ana terminó 25 min de enfoque en «Renovar licencia»».
- Los **montos de una tarjeta** solo se comparten si marcas la casilla, y antes aparece una **advertencia** que debes confirmar. Aun así, nunca se comparte el detalle de los gastos: solo el total por periodo.
- Tus notas privadas nunca se comparten. Si borras el original, se retira automáticamente de quien lo recibió.
- En un **tablero compartido**, quien lo recibe puede mover las tarjetas, dejarles notas y enfocarse en las que usan enfoque; el dueño ve las notas dentro de su tarjeta y recibe un aviso por cada movimiento.
- La **campana** de la barra superior reúne los avisos: solicitudes, respuestas, notas, movimientos, enfoques terminados, horas límite, cortes y el resumen del día. Los nuevos también llegan como notificación del sistema.

### Avisos y alarmas
Los avisos los genera el **servidor** con `pg_cron`, así que llegan a la campana aunque Krono esté cerrado:

| Aviso | Cuándo |
|---|---|
| «Faltan 15 min para la hora límite de…» / «…empieza en 15 min» | 15 minutos antes de una tarea o junta con «Avisarme» (activado por defecto). |
| «Llegó la hora límite de…» / «Es hora de…» | Al llegar la hora. |
| Resumen del día | A la hora de avisos del perfil (7:00 por defecto, en tu zona horaria): lo que vence hoy, juntas, cumpleaños y tareas vencidas pendientes. |
| Corte y pago de tarjeta | 3 días antes. |

Con Krono abierto, además suena la alarma: la app revisa cada 30 segundos y marca cada aviso en la base de datos, así que no se repite al recargar ni en otra pestaña. Opcionalmente, los avisos de una cuenta también se mandan [por correo](#avisos-por-correo-opcional-una-sola-cuenta).

### Cuenta
- Registro con confirmación por correo y **recuperación de contraseña** («¿Olvidaste tu contraseña?»), que responde igual exista o no la cuenta para no revelar qué correos están registrados.
- Sugiere los correos con los que ya entraste en ese navegador (se pueden olvidar).
- Al salir o cambiar de cuenta, incluso desde otra pestaña, se borran de memoria los datos de la cuenta anterior.

### Modo claro y oscuro
Hay tres opciones, que rotan con un clic: claro, oscuro o el del sistema. La opción se guarda en `localStorage` y, en modo sistema, el tema cambia en vivo cuando cambia el del sistema. Se aplica antes del primer pintado, sin destello. En modo oscuro, los colores de categoría son más brillantes para superar un contraste de 5:1 sobre el fondo carbón.

---

## Arquitectura unificada

```
                         ┌─────────────────────────────┐
                         │        EVENTO (Krono)       │
                         │  tarea · junta              │
                         │  fecha · prioridad · estado │
                         └──────────────┬──────────────┘
          estado = columna              │             evento_id
        ┌───────────────────────────────┼──────────────────────────┐
        ▼                               ▼                          ▼
 ┌──────────────┐              ┌──────────────────┐       ┌──────────────────┐
 │   Tablero    │              │   Calendario     │       │ Sesión de enfoque│
 │  (Kanban)    │              │ + cumpleaños     │       │   (Pomodoro)     │
 └──────────────┘              │ + cortes/pagos   │       └────────┬─────────┘
                               └──────────────────┘                │ habito_id
                                                                    ▼
                         ┌─────────────────────────────┐   ┌──────────────────┐
                         │  Constancia diaria (vista)  │◄──│      Hábito      │
                         │  enfoque + tareas + hábitos │   │  + registros     │
                         └─────────────────────────────┘   └──────────────────┘
```

**Un solo modelo de tarea.** No hay «tareas de Pomodoro» ni «tarjetas de Kanban» separadas. El `evento` de Krono tiene una `fecha` (calendario), un `estado` (tablero) y una `prioridad` (alta = ★ prioritaria). El tablero y el calendario son dos vistas de los mismos datos.

**El enfoque se vincula, no se duplica.** Cada `sesion_enfoque` apunta opcionalmente a un evento, a un hábito o a una tarea compartida. De ahí salen el tiempo enfocado por tarea, el cumplimiento automático de hábitos y los minutos del día.

**La constancia se calcula, no se guarda.** La vista `v_constancia_diaria` combina en un solo resultado las sesiones, las tareas completadas y los hábitos cumplidos. No existe un contador que mantener sincronizado.

**Las reglas recurrentes no generan filas.** Los cumpleaños (cada año) y los cortes y pagos (cada mes) se guardan como regla. Las ocurrencias se calculan en `features/calendario/ocurrencias.ts`, una función pura y probada.

### Capas del frontend

| Capa | Dónde | Responsabilidad |
|---|---|---|
| Dominio | `features/*/periodos.ts`, `ocurrencias.ts`, `racha.ts`, `pomodoro.ts` | Reglas de negocio puras, sin React ni red. Con pruebas unitarias. |
| Datos | `features/*/api.ts` | Hooks de TanStack Query sobre Supabase. Llaves de caché centralizadas en `lib/queryClient.ts`. |
| Estado global | `EnfoqueProvider`, `TemaProvider`, `AuthProvider` | Lo que debe sobrevivir a la navegación. |
| UI | `components/ui/`, `features/*/*.tsx` | Componentes reutilizables y pantallas por feature. |

Invalidar un prefijo de caché refresca todas las vistas que dependen de él. Por ejemplo, completar una tarea invalida `['eventos']` y `['constancia']`, y se actualizan a la vez Hoy, el calendario, el tablero y el mapa de calor. Mover tarjetas en el tablero es **optimista**: el cambio se ve al instante y se revierte si falla.

---

## Modelo de datos

Todo está en [`supabase/schema.sql`](supabase/schema.sql), un único script **idempotente** (se puede ejecutar varias veces sin perder datos).

```mermaid
erDiagram
    auth_users ||--|| perfiles : tiene
    auth_users ||--o{ eventos : crea
    auth_users ||--o{ habitos : crea
    eventos ||--o{ sesiones_enfoque : "tiempo enfocado"
    habitos ||--o{ sesiones_enfoque : "minutos de enfoque"
    habitos ||--o{ registros_habito : "cumplimiento diario"
    tarjetas ||--o{ gastos : acumula
    contactos ||--o{ cumpleanos : "vinculado a"
```

| Tabla | Contenido |
|---|---|
| `perfiles` | Preferencias por usuario: zona horaria, duraciones del Pomodoro, hora de avisos. Se crea sola al registrarse. |
| `tableros` | Tableros Kanban de cada usuario; `terminado` marca el proyecto terminado y `eliminado_en`, que está en la papelera. |
| `eventos` | Tareas y juntas: tablero (en tareas), fecha y hora (límite en tareas), contexto, prioridad, estado Kanban, `oculta`, `con_enfoque`, alarma y cuándo se avisó (`alarma_notificada_en`, `aviso_previo_en`). |
| `historial_tareas` | Quién cambió qué en cada tarjeta de un tablero. Lo escribe un trigger. |
| `sesiones_enfoque` | Cada Pomodoro: inicio, fin, segundos planeados y reales, si se completó, y su vínculo. |
| `habitos` / `registros_habito` | Hábitos con días programados, meta diaria y meta de minutos de enfoque; un registro por hábito y día. |
| `cumpleanos` | Regla anual, con año conocido o no y vínculo opcional a un contacto. |
| `tarjetas` / `gastos` | Regla de corte y pago; gastos por tarjeta. |
| `contactos` | Directorio en 4 categorías. |
| `compartidos` | Qué compartió quién con quién, si incluye montos y su estado (pendiente, aceptado o rechazado). |
| `notas_compartidas` | Notas de hasta 140 caracteres sobre una tarea compartida o una tarjeta de un tablero compartido; el nombre del autor lo pone la base. |
| `avisos` | Bandeja de avisos de cada usuario; la llenan triggers y tareas programadas, nunca el cliente. |
| `recordatorios_tarjeta` | Qué recordatorio de corte o pago ya se mandó a quién, para no repetirlo. Sin acceso desde la API. |

| Vista | Para qué |
|---|---|
| `v_enfoque_por_evento` | Sesiones y segundos enfocados por tarea. |
| `v_avance_habitos` | Avance de cada hábito por día: registros manuales más minutos de enfoque, y si se cumplió. |
| `v_constancia_diaria` | Actividad por día para el mapa de calor. |

| Tarea de `pg_cron` | Frecuencia | Qué hace |
|---|---|---|
| `krono-avisar-vencimientos` | cada minuto | Avisos de 15 minutos antes y de hora límite. |
| `krono-resumen-diario` | cada 5 min | Resumen del día, una vez al día por usuario. |
| `krono-avisar-tarjetas` | cada hora | Recordatorios de corte y pago. |
| `krono-vaciar-papelera` | diario, 3:17 | Borra los tableros con más de 15 días en la papelera. |
| `krono-enviar-correos` | cada minuto | Llama a la Edge Function de correo si hay avisos pendientes (solo si está configurada). |

### Seguridad

- **Row Level Security** en todas las tablas. Cada usuario solo lee y modifica sus filas (`user_id = auth.uid()`), y el rol `anon` no tiene acceso.
- **Llaves foráneas compuestas** `(id, user_id)` entre tablas del usuario. Aunque alguien conozca el id de una tarjeta ajena, la base de datos rechaza ligarle un gasto.
- Las vistas usan **`security_invoker`**, así que aplican el RLS de quien consulta.
- `user_id` toma `auth.uid()` por defecto: el frontend nunca lo envía.
- Las restricciones `CHECK` validan las reglas en el servidor, no solo en el formulario. Por ejemplo: una junta exige contexto, fecha y hora; una tarjeta usa días de gracia **o** día fijo, nunca ambos; no hay alarma sin hora.
- **Compartir no abre las tablas de origen.** El destinatario nunca lee `eventos`, `tarjetas` ni `gastos` del propietario: todo pasa por funciones `security definer` (`compartir`, `responder_compartido`, `recibidos`) que validan la propiedad y devuelven solo los campos necesarios. Las notas solo las escribe el destinatario de una tarea aceptada.
- Las funciones internas (avisos programados, papelera, correo) **no se pueden llamar desde la API**: se les retira el permiso a `anon` y `authenticated`, y solo las ejecuta `pg_cron`.
- Al borrar una tarea o un hábito, sus sesiones de enfoque **se conservan** sin vínculo (`ON DELETE SET NULL (columna)`), para no perder la historia de constancia.

---

## Estructura del proyecto

```
krono-web/
├── public/_redirects           Netlify: toda ruta la resuelve index.html (SPA)
├── supabase/
│   ├── schema.sql              tablas, RLS, vistas, triggers, tareas programadas y datos de ejemplo
│   └── functions/enviar-correos/  Edge Function que manda los avisos por Gmail
├── src/
│   ├── main.tsx                proveedores: tema → TanStack Query → sesión
│   ├── App.tsx                 rutas (las secundarias se cargan bajo demanda)
│   ├── index.css               Tailwind v4: variante dark y paleta de Krono como tokens
│   ├── lib/
│   │   ├── supabase.ts         cliente tipado de Supabase
│   │   ├── queryClient.ts      cliente de TanStack Query y llaves de caché
│   │   ├── fechas.ts           fechas 'YYYY-MM-DD' en hora local
│   │   ├── formato.ts          moneda, duraciones, fechas en español, búsqueda sin acentos
│   │   ├── sonido.ts           tonos con Web Audio
│   │   └── notificaciones.ts   notificaciones del sistema
│   ├── types/database.ts       tipos de la base, con el formato de `supabase gen types`
│   ├── components/
│   │   ├── ui/                 Boton, Campos, Dialogo, Panel, Insignia, Segmentado, Estados
│   │   └── layout/AppShell.tsx barra lateral, barra superior y navegación móvil
│   └── features/
│       ├── hoy/                panel central
│       ├── calendario/         cuadrícula, ocurrencias, categorías y marcas
│       ├── eventos/            tablero Kanban, formulario de tarea o junta, fila de ocurrencia
│       ├── enfoque/            máquina de estados Pomodoro, proveedor global y pantalla
│       ├── constancia/         hábitos, rachas y mapa de calor
│       ├── tableros/           tableros, historial (Actividad) y papelera
│       ├── compartir/          envíos, recibidos, notas y campana de avisos
│       ├── tarjetas/           periodos de facturación y gastos
│       ├── directorio/         contactos
│       ├── cumpleanos/         cumpleaños
│       ├── alarmas/            revisión periódica de alarmas
│       ├── perfil/             preferencias del usuario
│       ├── auth/               sesión, pantalla de acceso y ruta protegida
│       └── tema/               modo claro/oscuro persistente
```

Cada feature contiene su `api.ts` (datos), su lógica pura si la tiene y sus componentes. Una feature puede usar la de otra (el tablero abre el temporizador), pero los componentes de `components/ui/` no conocen ninguna feature.

---

## Instalación en local

### Requisitos

- **Node.js 20.19** o superior (lo pide Vite 8).
- Una cuenta gratuita de **[Supabase](https://supabase.com)**.

### 1. Clonar e instalar

```bash
git clone https://github.com/alejandrogonzalezchavez742-cyber/Krono_Web.git
cd Krono_Web
npm install
```

### 2. Crear la base de datos

1. Crea un proyecto en [supabase.com/dashboard](https://supabase.com/dashboard).
2. En **Database → Extensions**, activa **pg_cron** y **pg_net** (los usan los avisos programados y el correo).
3. Abre **SQL Editor → New query**, pega el contenido de [`supabase/schema.sql`](supabase/schema.sql) y pulsa **Run**. Si el editor corta el texto al pegarlo (el script es largo), pégalo por secciones en orden, cada una en su propia consulta: el script es idempotente.
4. Comprueba las tareas programadas con `select jobname, schedule from cron.job;`.
5. Opcional, para desarrollar más rápido: en **Authentication → Sign In / Providers → Email**, desactiva **Confirm email**. Así no hace falta confirmar el correo al registrarte.

### 3. Configurar las variables de entorno

```bash
cp .env.example .env.local
```

Rellena `.env.local` con los datos de **Project Settings → API**:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-clave-anon-publica
```

La clave `anon` es pública por diseño: lo que protege los datos es el RLS. **Nunca** pongas la clave `service_role` en el frontend. `.env.local` está excluido del repositorio.

### 4. Ejecutar

```bash
npm run dev
```

Abre `http://localhost:5173`, crea tu cuenta y, con la cuenta vacía, pulsa **Cargar ejemplo** en la pantalla Hoy para ver todas las funciones con datos.

### Regenerar los tipos (opcional)

Si cambias el esquema, puedes reemplazar los tipos escritos a mano por los generados:

```bash
npx supabase gen types typescript --project-id <id-del-proyecto> > src/types/database.ts
```

---

## Avisos por correo (opcional, una sola cuenta)

Los avisos de la campana (15 minutos antes, hora límite, resumen de las 7:00, cortes y pagos) se pueden mandar por correo a **una sola cuenta**, con Gmail:

1. En la cuenta de Google que enviará: activa la verificación en 2 pasos y crea una **contraseña de aplicación** en <https://myaccount.google.com/apppasswords>.
2. Supabase → **Edge Functions** → **Secrets**: `GMAIL_USUARIO`, `GMAIL_CONTRASENA_APP` y `CORREO_DESTINO`. Opcional: `NOMBRE_REMITENTE` (por defecto «Pingui_Dev:Krono»). La contraseña **nunca** va en el código, en la base de datos ni en el chat: si se expone, bórrala en Google y crea otra.
3. Despliega `supabase/functions/enviar-correos` (desde el editor del dashboard o con `npx supabase functions deploy enviar-correos`) con **Verify JWT desactivado**: la protege un token aleatorio que la base genera en el Vault (`krono_token_correos`) y que nunca sale de ahí.
4. Guarda en el Vault, con `select vault.create_secret('<valor>', '<nombre>');`:
   - `krono_correo_destino`: el correo de la cuenta de Krono que recibirá los avisos.
   - `krono_url_correos`: `https://<proyecto>.supabase.co/functions/v1/enviar-correos`.
   - `krono_llave_publica`: la *publishable key* del proyecto (la puerta de Supabase pide una llave en cada llamada; basta la pública).

pg_cron llama a la función cada minuto, solo si hay avisos pendientes de esa cuenta (de las últimas 2 horas). La función comprueba el token, vuelve a comprobar que cada aviso sea de la cuenta destino, escapa el texto antes de meterlo en el HTML y marca cada aviso como enviado solo cuando Gmail lo acepta. El destinatario es fijo: la función no acepta direcciones ni textos de fuera.

---

## Publicar en Netlify

1. En Netlify, **Add new site → Import from Git** y elige este repositorio. Netlify detecta Vite: compila con `npm run build` y publica `dist/`.
2. En **Keys and secrets** (o *Environment variables*) agrega solo `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. Son públicas; **nunca** pongas ahí una `sb_secret_…`, la `service_role` ni la contraseña de Gmail.
3. Cada push a `main` publica una versión nueva. `public/_redirects` hace que rutas como `/tablero` funcionen al recargar.
4. En Supabase → **Authentication → URL Configuration**:
   - **Site URL:** la dirección de Netlify (por ejemplo `https://krono-web.netlify.app`), sin rutas.
   - **Redirect URLs:** `https://krono-web.netlify.app/**` y, para desarrollar, `http://localhost:5173/**`.

   Sin esto, los correos de confirmación y de recuperación de contraseña llevan a `localhost`.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga en caliente. |
| `npm run build` | Revisión de tipos y compilación para producción en `dist/`. |
| `npm run preview` | Sirve la compilación de `dist/` en local. |
| `npm run typecheck` | Solo la revisión de tipos. |
| `npm test` | Pruebas de la lógica de dominio: periodos de tarjeta, ocurrencias del calendario, rachas y temporizador. |

---

## Decisiones técnicas

- **Fechas como texto `YYYY-MM-DD` en hora local** (`lib/fechas.ts`). `new Date('2026-01-31')` se interpreta en UTC y en México da el día anterior. Con texto se evita ese error y las comparaciones son alfabéticas.
- **El temporizador como reductor puro** (`pomodoro.ts`) y un proveedor que solo agrega efectos: reloj, guardado, sonido y notificación. La lógica se prueba sin navegador.
- **Montos en centavos al sumar** (`totalDe`), para que 0.1 + 0.2 no dé 0.30000000000000004.
- **`<dialog>` nativo** para los modales: el navegador ya resuelve el foco, la tecla Escape y el fondo inerte.
- **Tokens semánticos en Tailwind v4.** La paleta está en variables CSS (`:root` y `.dark`) y se expone con `@theme inline`, así que `bg-panel` o `text-tarea` cambian de color con el tema sin escribir `dark:` en cada componente.
- **Rutas con carga diferida.** Solo Hoy va en el paquete inicial; el resto de las pantallas se descarga al abrirlas.

---

## Roadmap

**Hecho**
- [x] Compartir entre cuentas (cumpleaños, tarjetas, tareas y tableros completos) con aceptar o rechazar.
- [x] Varios tableros, proyecto terminado, historial de cambios y papelera de 15 días.
- [x] Avisos del servidor: 15 minutos antes, hora límite, resumen diario y recordatorios de corte y pago.
- [x] Avisos por correo para una cuenta, con Gmail y secretos fuera del código.
- [x] Publicación en Netlify.

**Próximo**
- [ ] Elegir la anticipación de los avisos (hoy 15 minutos y 3 días) y si llegan por correo.
- [ ] **PWA instalable** con Service Worker, para recibir notificaciones push aunque la pestaña esté cerrada.
- [ ] **Página de ajustes**: nombre, zona horaria y hora de avisos (las columnas ya existen en `perfiles`; hoy la hora de avisos es 7:00 por defecto).
- [ ] Guardar el temporizador en curso en `localStorage` para que sobreviva a una recarga.

**Después**
- [ ] **Estadísticas de enfoque**: minutos por contexto (Trabajo, Casa, Amigos), por semana y por tarea.
- [ ] **Eventos recurrentes** (cada semana, cada mes) con la misma estrategia de regla + ocurrencias que los cumpleaños.
- [ ] **Subtareas** y orden manual dentro de cada columna del tablero.
- [ ] **Tiempo real** con Supabase Realtime, para sincronizar pestañas y dispositivos, y recibir los avisos al instante (hoy se revisan cada 30 segundos).
- [ ] **Presupuesto por tarjeta** y alerta al acercarse al límite.
- [ ] Importar y exportar a **iCalendar (.ics)** y CSV.

**Calidad**
- [ ] Pruebas de componentes con Testing Library y pruebas de extremo a extremo con Playwright.
- [ ] Pruebas del RLS con pgTAP contra una base de Supabase local (`supabase start`).
- [ ] Integración continua con GitHub Actions: tipos, pruebas y compilación en cada PR.
- [ ] Dividir el paquete de dependencias (supabase-js, React) en chunks propios y medir con Lighthouse.
- [ ] Internacionalización (hoy la interfaz está en español de México).

---

## Ramas

- `main`: versiones estables.
- `develop`: integración del trabajo en curso. Las funciones nuevas salen de aquí en ramas `feat/...`.
