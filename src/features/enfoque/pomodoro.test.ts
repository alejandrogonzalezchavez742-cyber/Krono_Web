import { describe, expect, it } from 'vitest'
import { estadoInicial, reducirPomodoro, transcurridos, type Duraciones } from './pomodoro'

const d: Duraciones = { enfoque: 25, descanso_corto: 5, descanso_largo: 15, ciclo: 2 }

describe('pomodoro', () => {
  it('no cuenta el tiempo en pausa', () => {
    let e = estadoInicial(d)
    e = reducirPomodoro(e, { tipo: 'iniciar', ahora: 0 })
    e = reducirPomodoro(e, { tipo: 'pausar', ahora: 60_000 })
    // Diez minutos en pausa
    e = reducirPomodoro(e, { tipo: 'iniciar', ahora: 660_000 })
    expect(transcurridos(e, 720_000)).toBe(120)
  })

  it('se detiene en cero aunque los ticks lleguen tarde', () => {
    let e = reducirPomodoro(estadoInicial(d), { tipo: 'iniciar', ahora: 0 })
    e = reducirPomodoro(e, { tipo: 'tick', ahora: 30 * 60_000 })
    expect(e).toMatchObject({ corriendo: false, restantes: 0 })
  })

  it('alterna enfoque y descansos, con uno largo al cerrar el ciclo', () => {
    let e = estadoInicial(d)
    e = reducirPomodoro(e, { tipo: 'siguiente', duraciones: d, enfoqueCompletado: true })
    expect(e.modo).toBe('descanso_corto')
    e = reducirPomodoro(e, { tipo: 'siguiente', duraciones: d, enfoqueCompletado: false })
    e = reducirPomodoro(e, { tipo: 'siguiente', duraciones: d, enfoqueCompletado: true })
    expect(e).toMatchObject({ modo: 'descanso_largo', enfoquesCompletados: 2, planeados: 900 })
  })
})
