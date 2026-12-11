/**
 * Reglas de facturación de Krono, como funciones puras.
 *
 * Un periodo va del día siguiente al corte anterior hasta el corte (ambos
 * incluidos). Los días de corte 29-31 se ajustan al último día de los meses
 * cortos. El pago se calcula con días de gracia tras el corte, o con un día
 * fijo: si ese día es menor o igual al de corte, cae en el mes siguiente.
 *
 * Una persona a la que le debo (tipo 'persona') solo tiene día de pago: se
 * guarda en dia_corte y el pago cae ese mismo día. Lo comprado desde el pago
 * anterior se le paga en el siguiente.
 *
 * Una compra a meses se reparte en cargos mensuales: el k-ésimo cae k meses
 * después de la compra (29-31 se ajustan al último día de los meses cortos).
 * Los centavos que sobran del reparto van en los primeros cargos. La vista
 * public.cargos de la base de datos usa la misma regla.
 */
import { ajustarDia, anioMes, dentro, sumarDias } from '@/lib/fechas'
import type { FechaISO, Gasto, Tarjeta } from '@/types/database'

/** Lo compartido antes de existir las personas llega sin tipo: es una tarjeta. */
export type ReglaTarjeta = Pick<Tarjeta, 'dia_corte' | 'dias_gracia' | 'dia_limite_pago'> & { tipo?: Tarjeta['tipo'] }

export const esPersona = (t: { tipo?: Tarjeta['tipo'] }) => t.tipo === 'persona'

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
  if (esPersona(t)) return corte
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

type GastoBase = Pick<Gasto, 'tarjeta_id' | 'fecha' | 'monto'> & Partial<Pick<Gasto, 'meses' | 'monto_total'>>

/** Un gasto, o una de las mensualidades de una compra a meses. */
export type Cargo<G extends GastoBase = GastoBase> = G & {
  /** Fecha de la compra; `fecha` es la del cargo */
  fecha_compra: FechaISO
  /** 1…meses; 1 de 1 en un gasto de contado */
  cuota: number
  meses: number
}

/** Reparte un gasto en sus cargos mensuales (uno solo si es de contado). */
export function cargosDe<G extends GastoBase>(g: G): Cargo<G>[] {
  const meses = Math.max(1, g.meses ?? 1)
  if (meses === 1) return [{ ...g, fecha_compra: g.fecha, cuota: 1, meses: 1 }]
  const centavos = Math.round(Number(g.monto_total ?? g.monto) * 100)
  const base = Math.trunc(centavos / meses)
  const sobra = centavos - base * meses
  const { anio, mes } = anioMes(g.fecha)
  const dia = Number(g.fecha.slice(8, 10))
  return Array.from({ length: meses }, (_, k) => ({
    ...g,
    fecha: ajustarDia(anio, mes + k, dia),
    fecha_compra: g.fecha,
    monto: (base + (k < sobra ? 1 : 0)) / 100,
    cuota: k + 1,
    meses,
  }))
}

/** Mensualidad de una compra a meses (la primera, que lleva los centavos sobrantes). */
export function mensualidad(g: GastoBase): number {
  return cargosDe(g)[0]!.monto
}

/** Cargos de una tarjeta que caen en el periodo, contando mensualidades de compras anteriores. */
export function gastosDelPeriodo<G extends GastoBase>(gastos: G[], tarjetaId: string, p: Periodo): Cargo<G>[] {
  return gastos.filter((g) => g.tarjeta_id === tarjetaId).flatMap(cargosDe).filter((c) => dentro(c.fecha, p.inicio, p.corte))
}

/** Suma en centavos para no arrastrar errores de punto flotante. */
export function totalDe(gastos: Pick<Gasto, 'monto'>[]): number {
  return gastos.reduce((s, g) => s + Math.round(Number(g.monto) * 100), 0) / 100
}
