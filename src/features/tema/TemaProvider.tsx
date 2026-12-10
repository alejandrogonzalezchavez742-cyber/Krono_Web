import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

/** 'sistema' sigue a prefers-color-scheme y cambia en vivo si cambia el sistema. */
export type PreferenciaTema = 'claro' | 'oscuro' | 'sistema'
type TemaAplicado = 'claro' | 'oscuro'

const LLAVE = 'krono-tema'
const consulta = () => window.matchMedia('(prefers-color-scheme: dark)')

function leerPreferencia(): PreferenciaTema {
  try {
    const v = localStorage.getItem(LLAVE)
    if (v === 'claro' || v === 'oscuro') return v
  } catch {
    // localStorage bloqueado (modo privado estricto): se usa el sistema
  }
  return 'sistema'
}

function resolver(p: PreferenciaTema): TemaAplicado {
  if (p !== 'sistema') return p
  return consulta().matches ? 'oscuro' : 'claro'
}

function aplicar(tema: TemaAplicado) {
  const raiz = document.documentElement
  raiz.classList.toggle('dark', tema === 'oscuro')
  raiz.style.colorScheme = tema === 'oscuro' ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema === 'oscuro' ? '#1E1F22' : '#FFFFFF')
}

interface ContextoTema {
  preferencia: PreferenciaTema
  tema: TemaAplicado
  setPreferencia: (p: PreferenciaTema) => void
  alternar: () => void
}

const Contexto = createContext<ContextoTema | null>(null)

export function TemaProvider({ children }: { children: ReactNode }) {
  const [preferencia, setPreferenciaEstado] = useState<PreferenciaTema>(leerPreferencia)
  const [tema, setTema] = useState<TemaAplicado>(() => resolver(preferencia))

  useEffect(() => {
    const actualizar = () => {
      const t = resolver(preferencia)
      setTema(t)
      aplicar(t)
    }
    actualizar()
    if (preferencia !== 'sistema') return
    const mq = consulta()
    mq.addEventListener('change', actualizar)
    return () => mq.removeEventListener('change', actualizar)
  }, [preferencia])

  const setPreferencia = useCallback((p: PreferenciaTema) => {
    setPreferenciaEstado(p)
    try {
      if (p === 'sistema') localStorage.removeItem(LLAVE)
      else localStorage.setItem(LLAVE, p)
    } catch {
      // Sin almacenamiento el tema cambia igual, solo que no se recuerda
    }
  }, [])

  const alternar = useCallback(() => setPreferencia(tema === 'oscuro' ? 'claro' : 'oscuro'), [tema, setPreferencia])

  const valor = useMemo(() => ({ preferencia, tema, setPreferencia, alternar }), [preferencia, tema, setPreferencia, alternar])
  return <Contexto value={valor}>{children}</Contexto>
}

export function useTema(): ContextoTema {
  const ctx = use(Contexto)
  if (!ctx) throw new Error('useTema debe usarse dentro de <TemaProvider>')
  return ctx
}
