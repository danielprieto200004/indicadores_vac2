/**
 * DATOS DEL REPORTE.
 *
 * El reporte no es el tablero impreso: necesita cosas que el tablero no
 * muestra —el enunciado completo de cada objetivo, la observación que
 * escribió el área, cuántas evidencias hay, qué trimestres quedaron en
 * blanco— y las necesita todas a la vez, porque el documento se lee de
 * corrido y sin filtros.
 *
 * Devuelve una estructura plana y serializable: la hoja se pinta en el
 * cliente para poder marcar y desmarcar secciones sin volver al servidor.
 */

import { listIndicators } from "@/server/repositories/indicators";
import { listObjectives } from "@/server/repositories/objectives";
import { listPeriods } from "@/server/repositories/periods";
import { shortNameFor } from "@/lib/objective-names";
import type { Profile } from "@/server/domain";
import type { TrafficLight } from "@/lib/status";

export type ReportIndicator = {
  id: string;
  name: string;
  areaName: string;
  /** Índice del objetivo macro (0-based) o null si es propio del área. */
  objectiveIndex: number | null;
  objectiveShort: string | null;
  target: number | null;
  value: number | null;
  percent: number | null;
  status: TrafficLight | null;
  comment: string | null;
  evidenceCount: number;
  periodLabel: string | null;
};

export type ReportObjective = {
  index: number;
  shortName: string;
  title: string;
  measure: string;
  target: string;
  responsible: string;
  indicators: ReportIndicator[];
  areaCount: number;
  averagePercent: number | null;
  missing: number;
};

export type ReportArea = {
  name: string;
  type: string;
  total: number;
  reported: number;
  averagePercent: number | null;
  evidenceCount: number;
  indicators: ReportIndicator[];
  /** Una casilla por objetivo, en el orden de `objectives`. */
  contributesTo: boolean[];
};

export type ReportQuarter = {
  quarter: number;
  label: string;
  monthsLabel: string;
  reported: number;
  averagePercent: number | null;
  status: "cerrado" | "abierto" | "futuro";
};

export type ReportData = {
  year: number;
  periodLabel: string;
  cutoffLabel: string;
  totals: {
    total: number;
    reported: number;
    averagePercent: number | null;
    ok: number;
    warn: number;
    danger: number;
    missing: number;
    withEvidence: number;
  };
  quarters: ReportQuarter[];
  objectives: ReportObjective[];
  areas: ReportArea[];
  indicators: ReportIndicator[];
};

const MESES = [
  "enero a marzo",
  "abril a junio",
  "julio a septiembre",
  "octubre a diciembre",
];
const ORDINAL = ["Primero", "Segundo", "Tercero", "Cuarto"];

const avg = (xs: number[]): number | null =>
  xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

export async function getReportData(profile: Profile, year?: number): Promise<ReportData> {
  const anio = year ?? new Date().getFullYear();

  const [indicators, objectives, periods] = await Promise.all([
    listIndicators(profile, { year: anio }),
    listObjectives(profile, { year: anio }),
    listPeriods(anio),
  ]);

  const indexOfObjective = new Map(objectives.map((o, i) => [o.id, i]));

  const toReportIndicator = (i: (typeof indicators)[number]): ReportIndicator => {
    const idx = i.objectiveId ? (indexOfObjective.get(i.objectiveId) ?? null) : null;
    return {
      id: `${i.legacySource}-${i.id}`,
      name: i.name,
      areaName: i.area?.name ?? "—",
      objectiveIndex: idx,
      objectiveShort:
        idx !== null ? shortNameFor(objectives[idx].title) : null,
      target: i.target,
      value: i.latest?.value ?? null,
      percent: i.latest ? Math.round(i.latest.percent) : null,
      status: i.latest?.status ?? null,
      comment: i.latest?.comment ?? null,
      evidenceCount: i.latest?.evidence.length ?? 0,
      periodLabel: i.latest?.period?.label ?? null,
    };
  };

  const filas = indicators.map(toReportIndicator);
  const conReporte = filas.filter((i) => i.percent !== null);

  /* ------------------------------ objetivos ----------------------------- */
  const reportObjectives: ReportObjective[] = objectives.map((o, index) => {
    const suyos = filas.filter((i) => i.objectiveIndex === index);
    const rep = suyos.filter((i) => i.percent !== null);
    return {
      index,
      shortName: shortNameFor(o.title),
      title: o.title,
      measure: o.measure,
      target: o.targets
        .filter((t) => t.value !== null || t.description)
        .map((t) => [t.value, t.description].filter(Boolean).join(" "))
        .join(" · "),
      responsible: o.responsibleText || "—",
      indicators: suyos,
      areaCount: new Set(suyos.map((i) => i.areaName)).size,
      averagePercent: avg(rep.map((i) => i.percent!)),
      missing: suyos.length - rep.length,
    };
  });

  /* -------------------------------- áreas ------------------------------- */
  const nombresArea = [...new Set(indicators.map((i) => i.area?.name).filter(Boolean))] as string[];
  const tipoPorArea = new Map(
    indicators.filter((i) => i.area).map((i) => [i.area!.name, i.area!.type]),
  );

  const reportAreas: ReportArea[] = nombresArea
    .map((name) => {
      const suyos = filas.filter((i) => i.areaName === name);
      const rep = suyos.filter((i) => i.percent !== null);
      return {
        name,
        type: tipoPorArea.get(name) ?? "otro",
        total: suyos.length,
        reported: rep.length,
        averagePercent: avg(rep.map((i) => i.percent!)),
        evidenceCount: suyos.reduce((s, i) => s + i.evidenceCount, 0),
        indicators: suyos,
        contributesTo: reportObjectives.map((o) =>
          suyos.some((i) => i.objectiveIndex === o.index),
        ),
      };
    })
    // Peor primero: el documento se lee por lo que necesita decisión.
    .sort((a, b) => (a.averagePercent ?? 999) - (b.averagePercent ?? 999));

  /* ----------------------------- trimestres ----------------------------- */
  //
  // Se recorren los CUATRO trimestres del año, no solo los que tienen datos.
  // Un trimestre en el que nadie reportó es justamente lo que hay que ver:
  // si solo se listaran los que tienen reportes, Q2 desaparecería del
  // documento y con él la pregunta de por qué nadie reportó.
  const hoy = new Date();
  const quarters: ReportQuarter[] = [1, 2, 3, 4].map((q) => {
    const delTrimestre = filas.filter((i) => i.periodLabel === `Q${q} ${anio}`);
    const periodo = periods.find((p) => p.quarter === q);
    const status: ReportQuarter["status"] =
      periodo?.status === "open"
        ? "abierto"
        : periodo?.status === "closed" || (periodo && new Date(periodo.end) < hoy)
          ? "cerrado"
          : "futuro";

    return {
      quarter: q,
      label: `${ORDINAL[q - 1]} · ${MESES[q - 1]}`,
      monthsLabel: MESES[q - 1],
      reported: delTrimestre.length,
      averagePercent: avg(delTrimestre.map((i) => i.percent!).filter((p) => p !== null)),
      status,
    };
  });

  const abierto = periods.find((p) => p.status === "open");

  return {
    year: anio,
    periodLabel: abierto
      ? `${ORDINAL[abierto.quarter - 1]} trimestre de ${anio}`.toLowerCase()
      : `Año ${anio}`,
    cutoffLabel: abierto
      ? `Corte al ${new Date(`${abierto.end}T12:00:00Z`).toLocaleDateString("es-CO", {
          day: "numeric",
          month: "long",
        })}`
      : "",
    totals: {
      total: filas.length,
      reported: conReporte.length,
      averagePercent: avg(conReporte.map((i) => i.percent!)),
      ok: filas.filter((i) => i.status === "verde").length,
      warn: filas.filter((i) => i.status === "naranja").length,
      danger: filas.filter((i) => i.status === "rojo").length,
      missing: filas.filter((i) => i.percent === null).length,
      withEvidence: conReporte.filter((i) => i.evidenceCount > 0).length,
    },
    quarters,
    objectives: reportObjectives,
    areas: reportAreas,
    indicators: filas,
  };
}
