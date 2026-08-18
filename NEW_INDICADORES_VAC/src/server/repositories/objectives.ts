/**
 * REPOSITORIO DE OBJETIVOS — adaptador sobre `macro_challenges`.
 *
 * El rollup se calcula aquí, en TypeScript, a partir de los indicadores. En
 * el esquema anterior vivía en la vista `vw_macro_rollup`, que era casi
 * imposible de leer y traducir. La regla de negocio se conserva intacta:
 * un objetivo solo está completo si TODOS sus indicadores están en verde,
 * y el estado prioriza rojo > naranja > verde.
 */

import { createSupabaseServerClient } from "@/server/supabase/server";
import { listIndicators } from "@/server/repositories/indicators";
import type { Indicator, Objective, ObjectiveRollup, Profile } from "@/server/domain";
import type { TrafficLight } from "@/lib/status";

function rollupOf(indicators: Indicator[]): ObjectiveRollup {
  const reported = indicators.filter((i) => i.latest !== null);
  const ok = reported.filter((i) => i.latest!.status === "verde").length;
  const warn = reported.filter((i) => i.latest!.status === "naranja").length;
  const danger = reported.filter((i) => i.latest!.status === "rojo").length;
  const missing = indicators.length - reported.length;

  const areaCount = new Set(indicators.map((i) => i.area?.id).filter(Boolean)).size;

  const averagePercent = reported.length
    ? Math.round(
        (reported.reduce((sum, i) => sum + i.latest!.percent, 0) / reported.length) * 100,
      ) / 100
    : null;

  // Completo solo si todos los indicadores activos están en verde.
  const isComplete = indicators.length > 0 && ok === indicators.length;

  // Prioridad del estado: rojo > naranja > verde. Sin reportes → null.
  let status: TrafficLight | null = null;
  if (reported.length > 0) {
    if (danger > 0) status = "rojo";
    else if (warn > 0 || missing > 0) status = "naranja";
    else status = "verde";
  }

  return {
    indicatorCount: indicators.length,
    areaCount,
    reported: reported.length,
    ok,
    warn,
    danger,
    missing,
    averagePercent,
    isComplete,
    status,
  };
}

type MacroRow = {
  id: string;
  year: number;
  reto: string;
  indicador: string;
  area_responsable_text: string;
  meta_1_value: number | null;
  meta_1_desc: string | null;
  meta_2_value: number | null;
  meta_2_desc: string | null;
};

function toObjective(row: MacroRow): Objective {
  const targets: Objective["targets"] = [];
  if (row.meta_1_value !== null || row.meta_1_desc) {
    targets.push({ value: row.meta_1_value, description: row.meta_1_desc });
  }
  if (row.meta_2_value !== null || row.meta_2_desc) {
    targets.push({ value: row.meta_2_value, description: row.meta_2_desc });
  }

  return {
    id: row.id,
    year: row.year,
    title: row.reto,
    measure: row.indicador,
    responsibleText: row.area_responsable_text,
    targets,
  };
}

/**
 * Objetivos institucionales con su rollup.
 *
 * El rollup se calcula sobre TODOS los indicadores del objetivo, no solo
 * los del área del usuario: un objetivo institucional se lee completo o no
 * se lee. Quien no sea admin ve el panorama del objetivo pero solo puede
 * abrir el detalle de los indicadores de su área.
 */
export async function listObjectives(
  profile: Profile,
  opts: { year?: number } = {},
): Promise<Objective[]> {
  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("macro_challenges")
    .select(
      "id,year,reto,indicador,area_responsable_text,meta_1_value,meta_1_desc,meta_2_value,meta_2_desc",
    )
    .order("created_at", { ascending: false });
  if (opts.year) query = query.eq("year", opts.year);

  const { data, error } = await query;
  if (error) throw new Error(`Objetivos: ${error.message}`);

  const objectives = ((data ?? []) as MacroRow[]).map(toObjective);

  // Los indicadores se piden con permisos de admin para que el rollup refleje
  // el objetivo completo. La visibilidad del detalle se controla aparte.
  const adminView: Profile = { ...profile, role: "admin" };
  const indicators = await listIndicators(adminView, { year: opts.year });

  const byObjective = new Map<string, Indicator[]>();
  for (const ind of indicators) {
    if (!ind.objectiveId) continue;
    const list = byObjective.get(ind.objectiveId) ?? [];
    list.push(ind);
    byObjective.set(ind.objectiveId, list);
  }

  return objectives.map((o) => ({ ...o, rollup: rollupOf(byObjective.get(o.id) ?? []) }));
}

export async function getObjective(
  profile: Profile,
  objectiveId: string,
): Promise<{ objective: Objective; indicators: Indicator[] } | null> {
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("macro_challenges")
    .select(
      "id,year,reto,indicador,area_responsable_text,meta_1_value,meta_1_desc,meta_2_value,meta_2_desc",
    )
    .eq("id", objectiveId)
    .maybeSingle();

  if (error) throw new Error(`Objetivo: ${error.message}`);
  if (!data) return null;

  const adminView: Profile = { ...profile, role: "admin" };
  const all = await listIndicators(adminView);
  const indicators = all.filter((i) => i.objectiveId === objectiveId);

  return {
    objective: { ...toObjective(data as MacroRow), rollup: rollupOf(indicators) },
    indicators,
  };
}
