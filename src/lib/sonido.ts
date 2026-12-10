/**
 * Tonos generados con Web Audio: no hay archivos que descargar.
 * El navegador solo deja sonar audio después de una interacción del usuario,
 * por eso el contexto se crea en el primer uso (al pulsar "Comenzar").
 */
let contexto: AudioContext | null = null

function obtenerContexto(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  contexto ??= new AudioContext()
  if (contexto.state === 'suspended') void contexto.resume()
  return contexto
}

function tono(frecuencia: number, inicio: number, duracion: number, volumen = 0.15) {
  const ctx = obtenerContexto()
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gan = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.value = frecuencia
  const t = ctx.currentTime + inicio
  gan.gain.setValueAtTime(0, t)
  gan.gain.linearRampToValueAtTime(volumen, t + 0.02)
  gan.gain.exponentialRampToValueAtTime(0.0001, t + duracion)
  osc.connect(gan).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + duracion + 0.05)
}

export const sonidos = {
  iniciar: () => tono(660, 0, 0.15),
  pausar: () => tono(440, 0, 0.15),
  /** Tres notas ascendentes: fin del enfoque o del descanso */
  terminar: () => {
    tono(523, 0, 0.3)
    tono(659, 0.18, 0.3)
    tono(784, 0.36, 0.5)
  },
  alarma: () => {
    for (let i = 0; i < 3; i++) tono(880, i * 0.35, 0.25, 0.2)
  },
}
