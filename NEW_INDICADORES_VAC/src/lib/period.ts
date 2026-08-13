/**
 * PERIODOS TRIMESTRALES.
 *
 * Hoy la base no tiene tabla de periodos: cada reporte guarda una fecha
 * suelta. Aquí el trimestre se DERIVA de esa fecha, lo que permite agrupar
 * y comparar sin tocar el esquema todavía.
 *
 * Cuando la base migre a Azure SQL, `report_periods` pasa a ser una tabla
 * real (con apertura y cierre) y este módulo solo cambia de fuente.
 */

export type Quarter = 1 | 2 | 3 | 4;

export type Period = {
  /** Identificador estable y ordenable: "2026-Q3". */
  id: string;
  year: number;
  quarter: Quarter;
  label: string;
  /** Fechas límite del trimestre (ISO, zona Bogotá). */
  start: string;
  end: string;
};

export function makePeriod(year: number, quarter: Quarter): Period {
  const startMonth = (quarter - 1) * 3;
  const start = new Date(Date.UTC(year, startMonth, 1));
  const end = new Date(Date.UTC(year, startMonth + 3, 0));
  return {
    id: `${year}-Q${quarter}`,
    year,
    quarter,
    label: `Q${quarter} ${year}`,
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

/** Trimestre al que pertenece una fecha. */
export function periodOfDate(date: string | Date | null | undefined): Period | null {
  if (!date) return null;
  const d = typeof date === "string" ? new Date(`${date.slice(0, 10)}T12:00:00Z`) : date;
  if (Number.isNaN(d.getTime())) return null;
  const quarter = (Math.floor(d.getUTCMonth() / 3) + 1) as Quarter;
  return makePeriod(d.getUTCFullYear(), quarter);
}

/** Trimestre en curso. */
export function currentPeriod(now: Date = new Date()): Period {
  const quarter = (Math.floor(now.getMonth() / 3) + 1) as Quarter;
  return makePeriod(now.getFullYear(), quarter);
}

/** El trimestre anterior a uno dado. */
export function previousPeriod(p: Period): Period {
  return p.quarter === 1
    ? makePeriod(p.year - 1, 4)
    : makePeriod(p.year, (p.quarter - 1) as Quarter);
}

/** Los `count` trimestres hasta `until`, del más antiguo al más reciente. */
export function periodsUpTo(until: Period, count: number): Period[] {
  const out: Period[] = [];
  let p = until;
  for (let i = 0; i < count; i++) {
    out.unshift(p);
    p = previousPeriod(p);
  }
  return out;
}

/** Orden cronológico por id ("2026-Q3"). */
export function comparePeriods(a: Period, b: Period): number {
  return a.year !== b.year ? a.year - b.year : a.quarter - b.quarter;
}
