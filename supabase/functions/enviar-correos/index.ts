/**
 * Edge Function "enviar-correos": manda por Gmail los avisos de Krono de
 * UNA sola cuenta. La dispara pg_cron (public.disparar_correos) cada minuto
 * cuando hay avisos pendientes.
 *
 * Seguridad:
 *  - La contraseña de aplicación de Gmail solo existe como secreto de la
 *    función (GMAIL_CONTRASENA_APP). No está en el código ni en la base.
 *  - El destinatario es fijo (CORREO_DESTINO). La petición no trae datos:
 *    nadie puede usarla para escribir a otra dirección ni elegir el texto.
 *  - Solo responde si trae el token aleatorio que vive en el Vault
 *    (krono_token_correos); la base lo compara, aquí no se guarda.
 *
 * Secretos (Supabase → Edge Functions → Secrets):
 *   GMAIL_USUARIO          cuenta de Gmail que envía
 *   GMAIL_CONTRASENA_APP   contraseña de aplicación de 16 letras
 *   CORREO_DESTINO         única dirección que recibe los avisos
 *   NOMBRE_REMITENTE       (opcional) nombre que se ve como remitente; por defecto "Pingui_Dev:Krono"
 * SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'

type Aviso = { id: string; tipo: string; texto: string; creado_en: string; correo: string }

const requerido = (nombre: string): string => {
  const valor = Deno.env.get(nombre)?.trim()
  if (!valor) throw new Error('Falta el secreto ' + nombre)
  return valor
}

/** Llave de servicio: Supabase la expone con nombres distintos según la versión de la plataforma. */
function llaveServicio(): string {
  const directa = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')
  if (directa?.trim()) return directa.trim()
  const varias = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (varias) {
    try {
      const llaves = JSON.parse(varias) as Record<string, string>
      const una = llaves.default ?? Object.values(llaves)[0]
      if (una) return una
    } catch {
      // formato inesperado: se reporta abajo como secreto faltante
    }
  }
  throw new Error('Falta la llave de servicio de Supabase')
}

const hora = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit' })

const ASUNTO: Record<string, string> = {
  tarea_por_vencer: 'Se acerca una hora límite',
  tarea_vence: 'Llegó una hora límite',
  resumen_dia: 'Tu día en Krono',
  corte_proximo: 'Se acerca un corte de tarjeta',
  pago_proximo: 'Se acerca una fecha de pago',
}

/** Escapa el texto antes de meterlo en HTML. */
const escapar = (t: string) =>
  t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Método no permitido', { status: 405 })

  try {
    const supabase = createClient(requerido('SUPABASE_URL'), llaveServicio(), {
      auth: { persistSession: false },
    })

    // 1. Solo quien tiene el token del Vault (la propia base de datos)
    const { data: valido } = await supabase.rpc('validar_token_correos', { p_token: req.headers.get('x-krono-token') ?? '' })
    if (valido !== true) return new Response('No autorizado', { status: 401 })

    const destino = requerido('CORREO_DESTINO').toLowerCase()
    const { data: avisos, error } = await supabase.rpc('avisos_para_correo')
    if (error) throw error
    // Doble candado: solo avisos de la cuenta cuyo correo es el destino fijo
    const lista = ((avisos ?? []) as Aviso[]).filter((a) => a.correo.toLowerCase() === destino)
    if (!lista.length) return Response.json({ enviados: 0 })

    const usuario = requerido('GMAIL_USUARIO')
    const transporte = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: usuario, pass: requerido('GMAIL_CONTRASENA_APP').replace(/\s/g, '') },
    })

    const asunto =
      lista.length === 1 ? 'Krono · ' + (ASUNTO[lista[0]!.tipo] ?? 'Aviso') : 'Krono · ' + lista.length + ' avisos nuevos'
    const lineas = lista.map((a) => hora.format(new Date(a.creado_en)) + ' · ' + a.texto)
    const parrafos = lista.map(
      (a) =>
        '<p style="margin:0 0 14px"><span style="color:#6b7280">' +
        hora.format(new Date(a.creado_en)) +
        '</span><br>' +
        escapar(a.texto) +
        '</p>',
    )

    await transporte.sendMail({
      // nodemailer pone comillas al nombre si trae signos como ":"
      from: { name: Deno.env.get('NOMBRE_REMITENTE')?.trim() || 'Pingui_Dev:Krono', address: usuario },
      to: destino,
      subject: asunto,
      text: lineas.join('\n\n') + '\n\n— Krono',
      html:
        '<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#1f2328">' +
        parrafos.join('') +
        '<p style="margin-top:20px;color:#6b7280;font-size:13px">— Krono</p></div>',
    })

    const { error: errorMarcar } = await supabase.rpc('marcar_avisos_enviados', { p_ids: lista.map((a) => a.id) })
    if (errorMarcar) throw errorMarcar
    return Response.json({ enviados: lista.length })
  } catch (e) {
    // Sin detalles hacia fuera: el error completo queda en los logs de la función
    console.error('enviar-correos:', e instanceof Error ? e.message : e)
    return new Response('Error al enviar', { status: 500 })
  }
})
