/**
 * AGREGACIONES DEL TABLERO.
 *
 * Toma los indicadores del repositorio y los resume para la pantalla.
 * No consulta la base directamente: cuando el esquema migre a Azure SQL,
 * este archivo no cambia.
 */

import { listIndicators } from "@/server/repositories/indicators";
import { listObjectives } from "@/server/repositories/objectives";
import { shortNameFor } from "@/lib/objective-names";
import { currentPeriod, type Period } from "@/lib/period";
import type { Indicator, Profile } from "@/server/domain";
import type { TrafficLight } from "@/lib/status";

/** El filtro vive en la URL, así el tablero se puede compartir por enlace. */
export type Filters = {
  areaId?: string;
  /** Id de objetivo macro, o "propios" para los que no cuelgan de ninguno. */
  objectiveId?: string;
};

export type Counts = { ok: number; warn: number; danger: number; missing: number };

export type ObjectiveCard = {
  id: string;
  index: number;
  shortName: string;
  title: string;
  measure: string;
  target: string;
  responsible: string;
  indicators: number;
  areas: number;
  missing: number;
  averagePercent: number | null;
  status: TrafficLight | null;
  /** false cuando el área filtrada no aporta a este objetivo. */
  contributes: boolean;
};

export type AreaRow = {
  id: string;
  name: string;
  indicators: number;
  reported: number;
  averagePercent: number | null;
  /** Una casilla por objetivo, en el mismo orden que `objectives`. */
  coverage: boolean[];
};

export type QuarterPoint = { period: Period; count: number; averagePercent: number | null };

export type Tablero = {
  period: Period;
  scope: { areaName: string | null; objectiveName: string | null; count: number };
  totals: Counts & { total: number; reported: number; averagePercent: number | null };
  quarters: QuarterPoint[];
  objectives: ObjectiveCard[];
  areas: AreaRow[];
  indicators: Indicator[];
  /** Áreas que no aportan a ningún objetivo macro. */
  withoutObjective: string[];
};

const avg = (xs: number[]): number | null =>
  xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

function count(list: Indicator[]): Counts {
  const c: Counts = { ok: 0, warn: 0, danger: 0, missing: 0 };
  for (const i of list) {
    const s = i.latest?.status;
    if (s === "verde") c.ok++;
    else if (s === "naranja") c.warn++;
    else if (s === "rojo") c.danger++;
    else c.missing++;
  }
  return c;
}

/** Estado de un objetivo a partir del promedio de sus indicadores. */
function statusOfAverage(a: number | null): TrafficLight | null {
  if (a === null) return null;
  return a >= 80 ? "verde" : a >= 40 ? "naranja" : "rojo";
}

export async function getTablero(profile: Profile, filters: Filters = {}): Promise<Tablero> {
  const [all, objectiveList] = await Promise.all([
    listIndicators(profile),
    listObjectives(profile),
  ]);

  // El alcance lo definen SOLO área y objetivo. El estado se filtra dentro
  // de la tabla, para no falsear las cifras de arriba.
  const inScope = all.filter((i) => {
    if (filters.areaId && i.area?.id !== filters.areaId) return false;
    if (filters.objectiveId === "propios") return i.objectiveId === null;
    if (filters.objectiveId && i.objectiveId !== filters.objectiveId) return false;
    return true;
  });

  const reported = inScope.filter((i) => i.latest !== null);
  const totals = {
    ...count(inScope),
    total: inScope.length,
    reported: reported.length,
    averagePercent: avg(reported.map((i) => i.latest!.percent)),
  };

  // --- Trimestres: se agrupan por el periodo del último reporte ---
  const byQuarter = new Map<string, { period: Period; pcts: number[] }>();
  for (const i of inScope) {
    const p = i.latest?.period;
    if (!p) continue;
    const e = byQuarter.get(p.id) ?? { period: p, pcts: [] };
    e.pcts.push(i.latest!.percent);
    byQuarter.set(p.id, e);
  }
  const quarters: QuarterPoint[] = [...byQuarter.values()]
    .sort((a, b) => a.period.year - b.period.year || a.period.quarter - b.period.quarter)
    .map((e) => ({ period: e.period, count: e.pcts.length, averagePercent: avg(e.pcts) }));

  // --- Objetivos macro ---
  const objectives: ObjectiveCard[] = objectiveList.map((o, idx) => {
    const mine = inScope.filter((i) => i.objectiveId === o.id);
    // Si hay filtro de área, "no aporta" se juzga sobre esa área, no sobre el alcance.
    const forArea = filters.areaId
      ? all.filter((i) => i.objectiveId === o.id && i.area?.id === filters.areaId)
      : mine;
    const rep = mine.filter((i) => i.latest !== null);
    const a = avg(rep.map((i) => i.latest!.percent));

    return {
      id: o.id,
      index: idx + 1,
      shortName: shortNameFor(o.title),
      title: o.title,
      measure: o.measure,
      target: o.targets
        .map((t) => [t.value, t.description].filter(Boolean).join(" "))
        .filter(Boolean)
        .join(" · "),
      responsible: o.responsibleText,
      indicators: mine.length,
      areas: new Set(mine.map((i) => i.area?.id).filter(Boolean)).size,
      missing: mine.length - rep.length,
      averagePercent: a,
      status: statusOfAverage(a),
      contributes: forArea.length > 0,
    };
  });

  // --- Áreas, con su cobertura por objetivo ---
  const areaMap = new Map<string, { id: string; name: string; items: Indicator[] }>();
  for (const i of all) {
    if (!i.area) continue;
    const e = areaMap.get(i.area.id) ?? { id: i.area.id, name: i.area.name, items: [] };
    e.items.push(i);
    areaMap.set(i.area.id, e);
  }

  const areas: AreaRow[] = [...areaMap.values()]
    .map((a) => {
      const rep = a.items.filter((i) => i.latest !== null);
      return {
        id: a.id,
        name: a.name,
        indicators: a.items.length,
        reported: rep.length,
        averagePercent: avg(rep.map((i) => i.latest!.percent)),
        coverage: objectiveList.map((o) => a.items.some((i) => i.objectiveId === o.id)),
      };
    })
    .sort((x, y) => (x.averagePercent ?? 999) - (y.averagePercent ?? 999));

  const areaName = filters.areaId
    ? (areaMap.get(filters.areaId)?.name ?? null)
    : null;
  const objectiveName =
    filters.objectiveId === "propios"
      ? "Sin objetivo macro"
      : (objectives.find((o) => o.id === filters.objectiveId)?.shortName ?? null);

  return {
    period: currentPeriod(),
    scope: { areaName, objectiveName, count: inScope.length },
    totals,
    quarters,
    objectives,
    areas,
    indicators: inScope,
    withoutObjective: areas.filter((a) => !a.coverage.some(Boolean)).map((a) => a.name),
  };
}
