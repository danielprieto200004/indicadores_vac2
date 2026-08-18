/**
 * AGREGACIONES DEL TABLERO.
 *
 * Todo se calcula a partir de `listIndicators` + el historial completo de
 * reportes, así que cuando el esquema cambie no hay que rehacer estas
 * funciones: solo cambia de dónde vienen los indicadores.
 */

import { createSupabaseServerClient } from "@/server/supabase/server";
import { listIndicators } from "@/server/repositories/indicators";
import { listObjectives } from "@/server/repositories/objectives";
import type { Indicator, Profile } from "@/server/domain";
import { comparePeriods, currentPeriod, periodOfDate, type Period } from "@/lib/period";
import type { TrafficLight } from "@/lib/status";

export type StatusCounts = { ok: number; warn: number; danger: number; missing: number };

export type QuarterPoint = {
  period: Period;
  reports: number;
  averagePercent: number | null;
  counts: StatusCounts;
};

export type AreaRow = {
  areaId: string;
  areaName: string;
  indicators: number;
  reported: number;
  averagePercent: number | null;
  counts: StatusCounts;
};

export type HeatCell = {
  areaId: string;
  objectiveId: string;
  indicators: number;
  status: TrafficLight | null;
  averagePercent: number | null;
};

/** Un objetivo con problemas, listo para el Nivel 2 del tablero. */
export type ObjectiveRisk = {
  id: string;
  title: string;
  averagePercent: number | null;
  status: TrafficLight;
  areas: number;
  danger: number;
  missing: number;
};

export type Dashboard = {
  period: Period;
  previous: Period | null;
  indicators: Indicator[];
  totals: StatusCounts & { total: number; reportedThisPeriod: number; averagePercent: number | null };
  deltas: { averagePercent: number | null; danger: number | null; ok: number | null };
  trend: QuarterPoint[];
  /** Trimestres sin ningún reporte, dentro del rango observado. */
  gaps: Period[];
  areas: AreaRow[];
  objectives: { id: string; title: string }[];
  /** Solo los objetivos que están mal. Los que van bien no se listan. */
  objectiveRisk: ObjectiveRisk[];
  objectivesOk: number;
  heatmap: HeatCell[];
  attention: Indicator[];
};

function emptyCounts(): StatusCounts {
  return { ok: 0, warn: 0, danger: 0, missing: 0 };
}

function addStatus(c: StatusCounts, s: TrafficLight | null | undefined) {
  if (s === "verde") c.ok++;
  else if (s === "naranja") c.warn++;
  else if (s === "rojo") c.danger++;
  else c.missing++;
}

function avg(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

/** Peor primero: rojo, luego menor avance, luego sin reporte. */
function severity(i: Indicator): number {
  if (!i.latest) return 1;
  if (i.latest.status === "rojo") return 0;
  return 2;
}

export async function getDashboard(profile: Profile): Promise<Dashboard> {
  const supabase = await createSupabaseServerClient();
  const period = currentPeriod();

  const [indicators, objectiveList] = await Promise.all([
    listIndicators(profile),
    listObjectives(profile),
  ]);

  const visibleIds = new Set(indicators.map((i) => i.id));

  // --- Historial completo, para la serie trimestral ---
  const [contribHist, ownHist] = await Promise.all([
    supabase.from("progress_updates").select("contribution_id,period_end,percent,traffic_light"),
    supabase.from("area_own_updates").select("indicator_id,report_date,percent,traffic_light"),
  ]);

  type HistPoint = { indicatorId: string; date: string | null; percent: number; status: TrafficLight };
  const history: HistPoint[] = [];

  for (const r of (contribHist.data ?? []) as Array<{
    contribution_id: string;
    period_end: string | null;
    percent: number | null;
    traffic_light: TrafficLight | null;
  }>) {
    if (!visibleIds.has(r.contribution_id)) continue;
    history.push({
      indicatorId: r.contribution_id,
      date: r.period_end,
      percent: Number(r.percent) || 0,
      status: r.traffic_light ?? "rojo",
    });
  }

  for (const r of (ownHist.data ?? []) as Array<{
    indicator_id: string;
    report_date: string | null;
    percent: number | null;
    traffic_light: TrafficLight | null;
  }>) {
    if (!visibleIds.has(r.indicator_id)) continue;
    history.push({
      indicatorId: r.indicator_id,
      date: r.report_date,
      percent: Number(r.percent) || 0,
      status: r.traffic_light ?? "rojo",
    });
  }

  // --- Serie por trimestre ---
  const byPeriod = new Map<string, { period: Period; points: HistPoint[] }>();
  for (const h of history) {
    const p = periodOfDate(h.date);
    if (!p) continue;
    const entry = byPeriod.get(p.id) ?? { period: p, points: [] };
    entry.points.push(h);
    byPeriod.set(p.id, entry);
  }

  const observed = [...byPeriod.values()].sort((a, b) => comparePeriods(a.period, b.period));

  const trend: QuarterPoint[] = observed.map(({ period: p, points }) => {
    const counts = emptyCounts();
    for (const pt of points) addStatus(counts, pt.status);
    return {
      period: p,
      reports: points.length,
      averagePercent: avg(points.map((pt) => pt.percent)),
      counts,
    };
  });

  // --- Trimestres en blanco dentro del rango observado ---
  const gaps: Period[] = [];
  if (trend.length >= 2) {
    const first = trend[0].period;
    const last = trend[trend.length - 1].period;
    let y = first.year;
    let q = first.quarter as number;
    while (y < last.year || (y === last.year && q <= last.quarter)) {
      const id = `${y}-Q${q}`;
      if (!byPeriod.has(id)) {
        const gap = periodOfDate(`${y}-${String((q - 1) * 3 + 2).padStart(2, "0")}-15`);
        if (gap) gaps.push(gap);
      }
      q++;
      if (q > 4) {
        q = 1;
        y++;
      }
    }
  }

  // --- Totales del trimestre en curso ---
  const totalsCounts = emptyCounts();
  for (const i of indicators) {
    const inPeriod = i.latest?.period?.id === period.id;
    addStatus(totalsCounts, inPeriod ? i.latest!.status : null);
  }
  const reportedThisPeriod = indicators.filter((i) => i.latest?.period?.id === period.id).length;
  const currentAvg = avg(
    indicators.filter((i) => i.latest?.period?.id === period.id).map((i) => i.latest!.percent),
  );

  // --- Comparación contra el trimestre anterior CON datos ---
  const idxCurrent = trend.findIndex((t) => t.period.id === period.id);
  const prevPoint = idxCurrent > 0 ? trend[idxCurrent - 1] : (trend.length && idxCurrent === -1 ? trend[trend.length - 1] : null);

  const deltas = {
    averagePercent:
      currentAvg !== null && prevPoint?.averagePercent != null
        ? Math.round((currentAvg - prevPoint.averagePercent) * 10) / 10
        : null,
    danger: prevPoint ? totalsCounts.danger - prevPoint.counts.danger : null,
    ok: prevPoint ? totalsCounts.ok - prevPoint.counts.ok : null,
  };

  // --- Por área ---
  const areaMap = new Map<string, AreaRow>();
  for (const i of indicators) {
    if (!i.area) continue;
    const row =
      areaMap.get(i.area.id) ??
      ({
        areaId: i.area.id,
        areaName: i.area.name,
        indicators: 0,
        reported: 0,
        averagePercent: null,
        counts: emptyCounts(),
      } satisfies AreaRow);
    row.indicators++;
    const inPeriod = i.latest?.period?.id === period.id;
    if (inPeriod) row.reported++;
    addStatus(row.counts, inPeriod ? i.latest!.status : null);
    areaMap.set(i.area.id, row);
  }

  for (const [id, row] of areaMap) {
    const pcts = indicators
      .filter((i) => i.area?.id === id && i.latest?.period?.id === period.id)
      .map((i) => i.latest!.percent);
    row.averagePercent = avg(pcts);
  }

  const areas = [...areaMap.values()].sort(
    (a, b) => (b.averagePercent ?? -1) - (a.averagePercent ?? -1),
  );

  // --- Heatmap área × objetivo ---
  const objectives = objectiveList.map((o) => ({ id: o.id, title: o.title }));
  const heatmap: HeatCell[] = [];

  for (const area of areas) {
    for (const obj of objectives) {
      const cellIndicators = indicators.filter(
        (i) => i.area?.id === area.areaId && i.objectiveId === obj.id,
      );
      if (cellIndicators.length === 0) {
        heatmap.push({
          areaId: area.areaId,
          objectiveId: obj.id,
          indicators: 0,
          status: null,
          averagePercent: null,
        });
        continue;
      }

      const counts = emptyCounts();
      for (const i of cellIndicators) {
        addStatus(counts, i.latest?.period?.id === period.id ? i.latest!.status : null);
      }

      // Prioridad: rojo > naranja/sin reporte > verde.
      let status: TrafficLight | null = null;
      if (counts.danger > 0) status = "rojo";
      else if (counts.warn > 0 || counts.missing > 0) status = "naranja";
      else if (counts.ok > 0) status = "verde";

      heatmap.push({
        areaId: area.areaId,
        objectiveId: obj.id,
        indicators: cellIndicators.length,
        status,
        averagePercent: avg(
          cellIndicators
            .filter((i) => i.latest?.period?.id === period.id)
            .map((i) => i.latest!.percent),
        ),
      });
    }
  }

  // --- Objetivos con problemas (Nivel 2) ---
  const objectiveRisk: ObjectiveRisk[] = [];
  let objectivesOk = 0;

  for (const obj of objectives) {
    const own = indicators.filter((i) => i.objectiveId === obj.id);
    if (own.length === 0) continue;

    const counts = emptyCounts();
    for (const i of own) {
      addStatus(counts, i.latest?.period?.id === period.id ? i.latest!.status : null);
    }

    const status: TrafficLight =
      counts.danger > 0 ? "rojo" : counts.warn > 0 || counts.missing > 0 ? "naranja" : "verde";

    if (status === "verde") {
      objectivesOk++;
      continue;
    }

    objectiveRisk.push({
      id: obj.id,
      title: obj.title,
      averagePercent: avg(
        own.filter((i) => i.latest?.period?.id === period.id).map((i) => i.latest!.percent),
      ),
      status,
      areas: new Set(own.map((i) => i.area?.id).filter(Boolean)).size,
      danger: counts.danger,
      missing: counts.missing,
    });
  }

  // Peor primero
  objectiveRisk.sort((a, b) => {
    if (a.status !== b.status) return a.status === "rojo" ? -1 : 1;
    return (a.averagePercent ?? 0) - (b.averagePercent ?? 0);
  });

  // --- Lo que necesita acción ---
  const attention = [...indicators]
    .sort((a, b) => {
      const sa = severity(a);
      const sb = severity(b);
      if (sa !== sb) return sa - sb;
      return (a.latest?.percent ?? 0) - (b.latest?.percent ?? 0);
    })
    .filter((i) => severity(i) < 2)
    .slice(0, 8);

  return {
    period,
    previous: prevPoint?.period ?? null,
    indicators,
    totals: {
      ...totalsCounts,
      total: indicators.length,
      reportedThisPeriod,
      averagePercent: currentAvg,
    },
    deltas,
    trend,
    gaps,
    areas,
    objectives,
    objectiveRisk,
    objectivesOk,
    heatmap,
    attention,
  };
}
