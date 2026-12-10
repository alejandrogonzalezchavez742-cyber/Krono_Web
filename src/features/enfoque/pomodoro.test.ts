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

  it('acepta una duración libre antes de empezar, dentro de los límites', () => {
    let e = reducirPomodoro(estadoInicial(d), { tipo: 'duracion', minutos: 50 })
    expect(e).toMatchObject({ planeados: 3000, restantes: 3000 })
    expect(reducirPomodoro(e, { tipo: 'duracion', minutos: 999 }).planeados).toBe(240 * 60)
    e = reducirPomodoro(e, { tipo: 'iniciar', ahora: 0 })
    expect(reducirPomodoro(e, { tipo: 'duracion', minutos: 10 }).planeados).toBe(3000)
  })

  it('saltar un enfoque da un descanso corto aunque el ciclo esté cerrado', () => {
    let e = estadoInicial(d)
    e = reducirPomodoro(e, { tipo: 'siguiente', duraciones: d, enfoqueCompletado: true })
    e = reducirPomodoro(e, { tipo: 'siguiente', duraciones: d, enfoqueCompletado: false })
    e = reducirPomodoro(e, { tipo: 'siguiente', duraciones: d, enfoqueCompletado: true })
    expect(e.modo).toBe('descanso_largo')
    e = reducirPomodoro(e, { tipo: 'siguiente', duraciones: d, enfoqueCompletado: false })
    e = reducirPomodoro(e, { tipo: 'siguiente', duraciones: d, enfoqueCompletado: false })
    expect(e).toMatchObject({ modo: 'descanso_corto', enfoquesCompletados: 2 })
  })
})
