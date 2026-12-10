import { useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { Navigate, useLocation } from 'react-router'
import { Boton, CampoTexto, MensajeError, Panel, Segmentado } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { SelectorTema } from '@/features/tema/SelectorTema'
import { useAuth } from './AuthProvider'
import { leerCorreosRecientes, olvidarCorreo, recordarCorreo } from './correosRecientes'

type Modo = 'entrar' | 'registro'

export function EntrarPage() {
  const { sesion } = useAuth()
  const ubicacion = useLocation()
  const [modo, setModo] = useState<Modo>('entrar')
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [nombre, setNombre] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [recientes, setRecientes] = useState(leerCorreosRecientes)
  const campoContrasena = useRef<HTMLInputElement>(null)

  if (sesion) {
    const desde = (ubicacion.state as { desde?: string } | null)?.desde ?? '/'
    return <Navigate to={desde} replace />
  }

  async function recuperar() {
    if (!correo.trim()) return setError(new Error('Escribe tu correo y vuelve a pulsar "¿Olvidaste tu contraseña?".'))
    setEnviando(true)
    setError(null)
    setAviso(null)
    const r = await supabase.auth.resetPasswordForEmail(correo.trim(), { redirectTo: window.location.origin })
    setEnviando(false)
    if (r.error) return setError(new Error(traducir(r.error.message)))
    // Mismo mensaje exista o no la cuenta: no revela qué correos están registrados
    setAviso('Si hay una cuenta con ese correo, te enviamos un enlace para elegir una contraseña nueva.')
  }

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setError(null)
    setAviso(null)
    const r =
      modo === 'entrar'
        ? await supabase.auth.signInWithPassword({ email: correo, password: contrasena })
        : await supabase.auth.signUp({
            email: correo,
            password: contrasena,
            options: { data: { nombre: nombre.trim() || null }, emailRedirectTo: window.location.origin },
          })
    setEnviando(false)
    if (r.error) return setError(new Error(traducir(r.error.message)))
    // Solo se recuerda un correo que sí pudo entrar
    if (r.data.session) setRecientes(recordarCorreo(correo))
    // Con confirmación por correo, Supabase no da error si el correo ya existe: devuelve un usuario sin identidades
    if (modo === 'registro' && r.data.user && r.data.user.identities?.length === 0) {
      return setError(new Error('Ese correo ya tiene una cuenta. Entra con tu contraseña.'))
    }
    if (modo === 'registro' && !r.data.session) {
      setAviso('Te enviamos un correo para confirmar tu cuenta. Ábrelo y vuelve a entrar.')
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="absolute top-4 right-4">
        <SelectorTema />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <img src="/favicon.svg" alt="" className="mx-auto mb-3 size-12" />
          <h1 className="font-display text-2xl font-semibold">Krono</h1>
          <p className="mt-1 text-sm text-texto-2">Tu calendario, tu enfoque y tu constancia en un solo lugar.</p>
        </div>
        <Panel>
          <Segmentado
            etiqueta="Tipo de acceso"
            className="mb-5 w-full [&>button]:flex-1"
            valor={modo}
            onCambio={setModo}
            opciones={[
              { valor: 'entrar', etiqueta: 'Entrar' },
              { valor: 'registro', etiqueta: 'Crear cuenta' },
            ]}
          />
          <form onSubmit={enviar} className="flex flex-col gap-4">
            {modo === 'registro' && (
              <CampoTexto etiqueta="Nombre" name="name" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" />
            )}
            {modo === 'entrar' && recientes.length > 0 && (
              <div>
                <p className="mb-1.5 text-sm font-medium">Entrar como</p>
                <ul className="flex flex-col gap-1">
                  {recientes.map((c) => (
                    <li key={c} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setCorreo(c)
                          campoContrasena.current?.focus()
                        }}
                        className="min-w-0 flex-1 truncate rounded-lg border border-borde bg-superficie px-3 py-2 text-left text-sm hover:bg-hover aria-pressed:border-acento aria-pressed:bg-seleccion"
                        aria-pressed={c === correo}
                      >
                        {c}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecientes(olvidarCorreo(c))}
                        aria-label={`Olvidar ${c}`}
                        title="Olvidar este correo"
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-texto-3 hover:bg-hover hover:text-texto"
                      >
                        <X className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <CampoTexto
              etiqueta="Correo"
              type="email"
              name="email"
              required
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              autoComplete={modo === 'entrar' ? 'username email' : 'email'}
              list={modo === 'entrar' && recientes.length ? 'correos-recientes' : undefined}
            />
            <datalist id="correos-recientes">
              {recientes.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <CampoTexto
              etiqueta="Contraseña"
              type="password"
              name="password"
              ref={campoContrasena}
              required
              minLength={modo === 'registro' ? 8 : undefined}
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
              ayuda={modo === 'registro' ? 'Mínimo 8 caracteres.' : undefined}
            />
            {modo === 'entrar' && (
              <button type="button" onClick={() => void recuperar()} disabled={enviando} className="-mt-2 self-start text-sm text-acento-texto hover:underline">
                ¿Olvidaste tu contraseña?
              </button>
            )}
            {error && <MensajeError error={error} />}
            {aviso && <p className="rounded-lg bg-pago-tinte px-3 py-2 text-sm text-pago-texto">{aviso}</p>}
            <Boton type="submit" disabled={enviando}>
              {enviando ? 'Un momento…' : modo === 'entrar' ? 'Entrar' : 'Crear cuenta'}
            </Boton>
          </form>
        </Panel>
      </div>
    </main>
  )
}

function traducir(mensaje: string): string {
  if (/invalid login credentials/i.test(mensaje)) return 'Correo o contraseña incorrectos.'
  if (/email not confirmed/i.test(mensaje)) return 'Confirma tu correo antes de entrar.'
  if (/already registered/i.test(mensaje)) return 'Ese correo ya tiene una cuenta.'
  if (/rate limit|too many|for security purposes/i.test(mensaje)) return 'Demasiados intentos. Espera un momento y vuelve a intentarlo.'
  if (/password should be at least|weak password/i.test(mensaje)) return 'Elige una contraseña más segura, de al menos 8 caracteres.'
  return mensaje
}
