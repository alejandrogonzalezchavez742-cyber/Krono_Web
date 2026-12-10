import { useState, type FormEvent } from 'react'
import { Boton, CampoTexto, MensajeError, Panel } from '@/components/ui'
import { supabase } from '@/lib/supabase'
import { cerrarSesion, useAuth } from './AuthProvider'

const MINIMO = 8

/** Después de abrir el enlace de "olvidé mi contraseña". */
export function NuevaContrasena() {
  const { terminarRecuperacion } = useAuth()
  const [contrasena, setContrasena] = useState('')
  const [repetida, setRepetida] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const distintas = repetida.length > 0 && repetida !== contrasena

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (contrasena.length < MINIMO || contrasena !== repetida) return
    setEnviando(true)
    setError(null)
    const r = await supabase.auth.updateUser({ password: contrasena })
    setEnviando(false)
    if (r.error) return setError(new Error(traducir(r.error.message)))
    terminarRecuperacion()
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <img src="/favicon.svg" alt="" className="mx-auto mb-3 size-12" />
          <h1 className="font-display text-2xl font-semibold">Elige una contraseña nueva</h1>
          <p className="mt-1 text-sm text-texto-2">La anterior deja de funcionar en cuanto guardes esta.</p>
        </div>
        <Panel>
          <form onSubmit={enviar} className="flex flex-col gap-4">
            <CampoTexto
              etiqueta="Contraseña nueva"
              type="password"
              required
              minLength={MINIMO}
              autoComplete="new-password"
              autoFocus
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              ayuda={`Mínimo ${MINIMO} caracteres.`}
            />
            <CampoTexto
              etiqueta="Repítela"
              type="password"
              required
              autoComplete="new-password"
              value={repetida}
              onChange={(e) => setRepetida(e.target.value)}
              error={distintas ? 'No coinciden.' : null}
            />
            {error && <MensajeError error={error} />}
            <Boton type="submit" disabled={enviando || contrasena.length < MINIMO || contrasena !== repetida}>
              {enviando ? 'Guardando…' : 'Guardar y entrar'}
            </Boton>
            <Boton variante="fantasma" onClick={() => void cerrarSesion()}>
              Cancelar
            </Boton>
          </form>
        </Panel>
      </div>
    </main>
  )
}

function traducir(mensaje: string): string {
  if (/different from the old/i.test(mensaje)) return 'Debe ser distinta de la anterior.'
  if (/at least|too short|weak/i.test(mensaje)) return `Elige una contraseña más segura, de al menos ${MINIMO} caracteres.`
  return mensaje
}
