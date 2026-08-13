/**
 * REPOSITORIO DE ÁREAS.
 *
 * Un área es una dirección o una escuela de la Rectoría Bogotá. Es la unidad
 * de autorización de toda la plataforma: quien pertenece a un área ve y
 * reporta lo de esa área, y nada más.
 */

import { createSupabaseServerClient } from "@/server/supabase/server";
import { listIndicators, toEvidence } from "@/server/repositories/indicators";
import { listObjectives } from "@/server/repositories/objectives";
import { shortNameFor } from "@/lib/objective-names";
import { periodOfDate } from "@/lib/period";
import type { Area, AreaType, Profile, Report } from "@/server/domain";
import type { TrafficLight } from "@/lib/status";

type Row = { id: string; name: string; type: string; active: boolean };

const toArea = (r: Row): Area => ({
  id: r.id,
  name: r.name,
  type: r.type as AreaType,
  active: r.active,
});

/** Todas las áreas activas. */
export async function listAreas(): Promise<Area[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("areas")
    .select("id,name,type,active")
    .eq("active", true)
    .order("name");

  if (error) throw new Error(`Áreas: ${error.message}`);
  return (data ?? []).map((r) => toArea(r as Row));
}

/**
 * Áreas a nombre de las cuales este perfil puede actuar.
 *
 * Un admin puede actuar por cualquiera; un miembro solo por las suyas. Se usa
 * para poblar selectores: si devolviera todas para todos, el desplegable
 * ofrecería opciones que la acción va a rechazar después.
 */
export async function listAreasForProfile(profile: Profile): Promise<Area[]> {
  if (profile.role === "admin") return listAreas();
  return profile.areas.filter((a) => a.active);
}

/* ===================================================================== */
/*  Vista de Áreas y escuelas                                            */
/* ===================================================================== */

export type AreaSummary = {
  id: string;
  name: string;
  type: AreaType;
  total: number;
  reported: number;
  missing: number;
  evidenceCount: number;
  averagePercent: number | null;
  /** Índices de los objetivos macro a los que aporta. */
  objectiveIndexes: number[];
};

export type AreaIndicator = {
  id: string;
  source: "contribution" | "own";
  name: string;
  objectiveIndex: number | null;
  objectiveShort: string | null;
  objectiveTitle: string | null;
  target: number | null;
  value: number | null;
  percent: number | null;
  status: TrafficLight | null;
  lastPeriodLabel: string | null;
  /** Bitácora completa, de la entrega más reciente a la más antigua. */
  history: Report[];
};

export type AreaDetail = {
  summary: AreaSummary;
  indicators: AreaIndicator[];
  objectives: { index: number; shortName: string; title: string }[];
};

const promedio = (xs: number[]): number | null =>
  xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

/**
 * Todas las áreas con sus cifras, para la lista de la izquierda.
 *
 * Se calcula sobre TODOS los indicadores del área aunque quien mire sea de
 * otra: el panorama institucional se lee completo. Lo que sí se restringe es
 * el detalle, en `getAreaDetail`.
 */
export async function listAreaSummaries(profile: Profile): Promise<AreaSummary[]> {
  const vistaAdmin: Profile = { ...profile, role: "admin" };
  const [areas, indicators, objectives] = await Promise.all([
    listAreas(),
    listIndicators(vistaAdmin, {}),
    listObjectives(vistaAdmin, {}),
  ]);

  const indiceObjetivo = new Map(objectives.map((o, i) => [o.id, i]));

  return areas
    .map((a) => {
      const suyos = indicators.filter((i) => i.area?.id === a.id);
      const rep = suyos.filter((i) => i.latest);
      return {
        id: a.id,
        name: a.name,
        type: a.type,
        total: suyos.length,
        reported: rep.length,
        missing: suyos.length - rep.length,
        evidenceCount: suyos.reduce((s, i) => s + (i.latest?.evidence.length ?? 0), 0),
        averagePercent: promedio(rep.map((i) => Math.round(i.latest!.percent))),
        objectiveIndexes: [
          ...new Set(
            suyos
              .map((i) => (i.objectiveId ? indiceObjetivo.get(i.objectiveId) : undefined))
              .filter((n): n is number => n !== undefined),
          ),
        ],
      };
    })
    .filter((a) => a.total > 0);
}

/**
 * Detalle de un área con la bitácora completa de cada indicador.
 *
 * El historial se pide en DOS consultas —una por tabla de avances— y no una
 * por indicador. Con 35 indicadores en un área, lo segundo serían 35 viajes
 * a la base para pintar una pantalla.
 */
export async function getAreaDetail(
  profile: Profile,
  areaId: string,
): Promise<AreaDetail | null> {
  const summaries = await listAreaSummaries(profile);
  const summary = summaries.find((a) => a.id === areaId);
  if (!summary) return null;

  const vistaAdmin: Profile = { ...profile, role: "admin" };
  const [indicators, objectives] = await Promise.all([
    listIndicators(vistaAdmin, { areaIds: [areaId] }),
    listObjectives(vistaAdmin, {}),
  ]);

  const indiceObjetivo = new Map(objectives.map((o, i) => [o.id, i]));

  const idsAporte = indicators.filter((i) => i.legacySource === "contribution").map((i) => i.id);
  const idsPropios = indicators.filter((i) => i.legacySource === "own").map((i) => i.id);

  const historias = await loadHistories(idsAporte, idsPropios);

  const filas: AreaIndicator[] = indicators
    .map((i) => {
      const idx = i.objectiveId ? (indiceObjetivo.get(i.objectiveId) ?? null) : null;
      return {
        id: i.id,
        source: i.legacySource,
        name: i.name,
        objectiveIndex: idx,
        objectiveShort: idx !== null ? shortNameFor(objectives[idx].title) : null,
        objectiveTitle: idx !== null ? objectives[idx].title : null,
        target: i.target,
        value: i.latest?.value ?? null,
        percent: i.latest ? Math.round(i.latest.percent) : null,
        status: i.latest?.status ?? null,
        lastPeriodLabel: i.latest?.period?.label ?? null,
        history: historias.get(`${i.legacySource}-${i.id}`) ?? [],
      };
    })
    // Lo que no ha reportado primero, luego lo más bajo.
    .sort(
      (a, b) =>
        Number(a.percent === null) - Number(b.percent === null) ||
        (a.percent ?? 0) - (b.percent ?? 0),
    );

  return {
    summary,
    indicators: filas,
    objectives: objectives.map((o, index) => ({
      index,
      shortName: shortNameFor(o.title),
      title: o.title,
    })),
  };
}

/**
 * Bitácoras de varios indicadores en DOS consultas, no una por indicador.
 * La usa también la pantalla de gestión, donde el panel de reporte muestra
 * el historial al lado del formulario.
 */
export async function loadHistories(
  idsAporte: string[],
  idsPropios: string[],
): Promise<Map<string, Report[]>> {
  const supabase = await createSupabaseServerClient();
  const out = new Map<string, Report[]>();

  const [aportes, propios] = await Promise.all([
    idsAporte.length
      ? supabase
          .from("progress_updates")
          .select(
            "id,contribution_id,percent,current_value,traffic_light,comment," +
              "evidence_path,evidence_link,period_end,created_at",
          )
          .in("contribution_id", idsAporte)
          .order("period_end", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    idsPropios.length
      ? supabase
          .from("area_own_updates")
          .select(
            "id,indicator_id,percent,current_value,traffic_light,comment," +
              "evidence_path,evidence_link,report_date,created_at",
          )
          .in("indicator_id", idsPropios)
          .order("report_date", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (aportes.error) throw new Error(`Historial: ${aportes.error.message}`);
  if (propios.error) throw new Error(`Historial propios: ${propios.error.message}`);

  const push = (clave: string, r: Report) => {
    const list = out.get(clave) ?? [];
    list.push(r);
    out.set(clave, list);
  };

  for (const raw of (aportes.data ?? []) as unknown[]) {
    const r = raw as Record<string, unknown>;
    push(`contribution-${r.contribution_id as string}`, toReportRow(r, r.period_end as string));
  }
  for (const raw of (propios.data ?? []) as unknown[]) {
    const r = raw as Record<string, unknown>;
    push(`own-${r.indicator_id as string}`, toReportRow(r, r.report_date as string));
  }

  return out;
}

function toReportRow(r: Record<string, unknown>, date: string | null): Report {
  return {
    id: r.id as string,
    indicatorId: "",
    period: periodOfDate(date),
    date,
    value: (r.current_value as number) ?? null,
    percent: typeof r.percent === "number" ? r.percent : 0,
    status: (r.traffic_light as TrafficLight) ?? "rojo",
    comment: (r.comment as string) ?? null,
    evidence: toEvidence(r.evidence_path as string | null, r.evidence_link as string | null),
  };
}
