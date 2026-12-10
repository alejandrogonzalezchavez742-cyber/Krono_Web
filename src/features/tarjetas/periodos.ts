/**
 * Reglas de facturación de Krono, como funciones puras.
 *
 * Un periodo va del día siguiente al corte anterior hasta el corte (ambos
 * incluidos). Los días de corte 29-31 se ajustan al último día de los meses
 * cortos. El pago se calcula con días de gracia tras el corte, o con un día
 * fijo: si ese día es menor o igual al de corte, cae en el mes siguiente.
 */
import { ajustarDia, anioMes, dentro, sumarDias } from '@/lib/fechas'
import type { FechaISO, Gasto, Tarjeta } from '@/types/database'

export type ReglaTarjeta = Pick<Tarjeta, 'dia_corte' | 'dias_gracia' | 'dia_limite_pago'>

export interface Periodo {
  inicio: FechaISO
  corte: FechaISO
  pago: FechaISO
}

export function corteEn(t: ReglaTarjeta, anio: number, mes: number): FechaISO {
  return ajustarDia(anio, mes, t.dia_corte)
}

export function corteAnterior(t: ReglaTarjeta, corte: FechaISO): FechaISO {
  const { anio, mes } = anioMes(corte)
  return corteEn(t, anio, mes - 1)
}

export function pagoDeCorte(t: ReglaTarjeta, corte: FechaISO): FechaISO {
  if (t.dias_gracia != null) return sumarDias(corte, t.dias_gracia)
  const { anio, mes } = anioMes(corte)
  const dia = t.dia_limite_pago ?? t.dia_corte
  return ajustarDia(anio, dia <= t.dia_corte ? mes + 1 : mes, dia)
}

export function periodoDeCorte(t: ReglaTarjeta, corte: FechaISO): Periodo {
  return { inicio: sumarDias(corteAnterior(t, corte), 1), corte, pago: pagoDeCorte(t, corte) }
}

/** Periodo al que pertenece un gasto hecho en `fecha`. */
export function periodoQueContiene(t: ReglaTarjeta, fecha: FechaISO): Periodo {
  const { anio, mes } = anioMes(fecha)
  let corte = corteEn(t, anio, mes)
  if (fecha > corte) corte = corteEn(t, anio, mes + 1)
  return periodoDeCorte(t, corte)
}

export function desplazarPeriodo(t: ReglaTarjeta, p: Periodo, meses: number): Periodo {
  const { anio, mes } = anioMes(p.corte)
  return periodoDeCorte(t, corteEn(t, anio, mes + meses))
}

export function gastosDelPeriodo<G extends Pick<Gasto, 'tarjeta_id' | 'fecha'>>(gastos: G[], tarjetaId: string, p: Periodo): G[] {
  return gastos.filter((g) => g.tarjeta_id === tarjetaId && dentro(g.fecha, p.inicio, p.corte))
}

/** Suma en centavos para no arrastrar errores de punto flotante. */
export function totalDe(gastos: Pick<Gasto, 'monto'>[]): number {
  return gastos.reduce((s, g) => s + Math.round(Number(g.monto) * 100), 0) / 100
}
