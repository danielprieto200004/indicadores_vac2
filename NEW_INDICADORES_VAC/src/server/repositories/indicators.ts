/**
 * REPOSITORIO DE INDICADORES — adaptador sobre el esquema anterior.
 *
 * El modelo de dominio tiene UN tipo de indicador. La base todavía tiene dos
 * tablas (`area_contributions` y `area_own_indicators`) con sus dos tablas de
 * avances y sus dos vistas. Este archivo es el único lugar que sabe eso: lee
 * de ambas y devuelve una lista unificada.
 *
 * Cuando el esquema se unifique (Azure SQL), este archivo se reduce a la
 * mitad y `Indicator.legacySource` desaparece. Nada más cambia.
 */

import { createSupabaseServerClient } from "@/server/supabase/server";
import type { Area, AreaType, Evidence, Indicator, Profile, Report } from "@/server/domain";
import { periodOfDate } from "@/lib/period";
import type { TrafficLight } from "@/lib/status";

/* ------------------------------ helpers ------------------------------- */

/** `evidence_path` / `evidence_link` guardan texto suelto o un array JSON. */
function parseList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((s): s is string => typeof s === "string" && s.trim().length > 0);
      }
    } catch {
      /* cae a texto plano */
    }
  }
  return [trimmed];
}

/** Se exporta porque el repositorio de áreas lee las mismas dos columnas. */
export function toEvidence(pathRaw: string | null, linkRaw: string | null): Evidence[] {
  const files: Evidence[] = parseList(pathRaw).map((path) => ({
    kind: "file",
    path,
    name: decodeURIComponent(path.split("/").pop() ?? path),
  }));

  const links: Evidence[] = parseList(linkRaw).map((url) => {
    let label = url;
    try {
      label = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      /* URL inválida: se muestra tal cual */
    }
    return { kind: "link", url, label };
  });

  return [...files, ...links];
}

type JoinedArea = { id: string; name: string; type: string; active: boolean } | null;

function toArea(a: JoinedArea): Area | null {
  return a ? { id: a.id, name: a.name, type: a.type as AreaType, active: a.active } : null;
}

/** Supabase devuelve relaciones como objeto o como array según la consulta. */
function one<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

type LegacyUpdate = {
  update_id: string;
  percent: number | null;
  traffic_light: TrafficLight | null;
  current_value: number | null;
  comment: string | null;
  evidence_path: string | null;
  evidence_link: string | null;
};

function toReport(
  row: LegacyUpdate | undefined,
  indicatorId: string,
  date: string | null,
): Report | null {
  if (!row) return null;
  return {
    id: row.update_id,
    indicatorId,
    period: periodOfDate(date),
    date,
    value: row.current_value,
    percent: typeof row.percent === "number" ? row.percent : 0,
    status: row.traffic_light ?? "rojo",
    comment: row.comment,
    evidence: toEvidence(row.evidence_path, row.evidence_link),
  };
}

/* ------------------------------ consultas ----------------------------- */

export type IndicatorFilter = {
  year?: number;
  /** Solo indicadores de estas áreas. Si se omite, se usan las del perfil. */
  areaIds?: string[];
};

/**
 * Indicadores visibles para un perfil, unificados.
 * - admin: todos
 * - member: solo los de sus áreas
 */
export async function listIndicators(
  profile: Profile,
  filter: IndicatorFilter = {},
): Promise<Indicator[]> {
  const supabase = await createSupabaseServerClient();
  const isAdmin = profile.role === "admin";

  const scopeIds = filter.areaIds ?? (isAdmin ? undefined : profile.areas.map((a) => a.id));
  if (!isAdmin && (!scopeIds || scopeIds.length === 0)) return [];

  // --- Indicadores ligados a un objetivo (antes: aportes) ---
  let linkedQ = supabase
    .from("area_contributions")
    .select(
      "id,year,reto_area,indicador_area,meta_area,meta_desc,area_id,macro_id," +
        "areas(id,name,type,active),macro_challenges(reto)",
    )
    .eq("active", true);
  if (filter.year) linkedQ = linkedQ.eq("year", filter.year);
  if (scopeIds) linkedQ = linkedQ.in("area_id", scopeIds);

  // --- Indicadores propios del área (sin objetivo) ---
  let ownQ = supabase
    .from("area_own_indicators")
    .select("id,year,reto_area,indicador_area,meta_value,meta_desc,area_id,areas(id,name,type,active)")
    .eq("active", true);
  if (filter.year) ownQ = ownQ.eq("year", filter.year);
  if (scopeIds) ownQ = ownQ.in("area_id", scopeIds);

  const [linkedRes, ownRes] = await Promise.all([linkedQ, ownQ]);
  if (linkedRes.error) throw new Error(`Indicadores: ${linkedRes.error.message}`);
  if (ownRes.error) throw new Error(`Indicadores propios: ${ownRes.error.message}`);

  const linked = (linkedRes.data ?? []) as unknown as Array<{
    id: string;
    year: number;
    reto_area: string;
    indicador_area: string;
    meta_area: number | null;
    meta_desc: string | null;
    macro_id: string | null;
    areas: JoinedArea | JoinedArea[];
    macro_challenges: { reto: string } | { reto: string }[] | null;
  }>;

  const own = (ownRes.data ?? []) as unknown as Array<{
    id: string;
    year: number;
    reto_area: string;
    indicador_area: string;
    meta_value: number | null;
    meta_desc: string | null;
    areas: JoinedArea | JoinedArea[];
  }>;

  // --- Últimos reportes de ambos orígenes ---
  const linkedIds = linked.map((r) => r.id);
  const ownIds = own.map((r) => r.id);

  const [latestLinked, latestOwn] = await Promise.all([
    linkedIds.length
      ? supabase
          .from("vw_contribution_latest")
          .select(
            "contribution_id,update_id,percent,traffic_light,current_value,comment,evidence_path,evidence_link,period_end",
          )
          .in("contribution_id", linkedIds)
      : Promise.resolve({ data: [], error: null }),
    ownIds.length
      ? supabase
          .from("vw_area_own_latest")
          .select(
            "indicator_id,update_id,percent,traffic_light,current_value,comment,evidence_path,evidence_link,report_date",
          )
          .in("indicator_id", ownIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (latestLinked.error) throw new Error(`Reportes: ${latestLinked.error.message}`);
  if (latestOwn.error) throw new Error(`Reportes propios: ${latestOwn.error.message}`);

  const linkedLatest = new Map<string, LegacyUpdate & { period_end: string | null }>();
  for (const row of (latestLinked.data ?? []) as unknown as Array<
    LegacyUpdate & { contribution_id: string; period_end: string | null }
  >) {
    linkedLatest.set(row.contribution_id, row);
  }

  const ownLatest = new Map<string, LegacyUpdate & { report_date: string | null }>();
  for (const row of (latestOwn.data ?? []) as unknown as Array<
    LegacyUpdate & { indicator_id: string; report_date: string | null }
  >) {
    ownLatest.set(row.indicator_id, row);
  }

  const fromLinked: Indicator[] = linked.map((r) => {
    const l = linkedLatest.get(r.id);
    return {
      id: r.id,
      name: r.indicador_area,
      description: r.reto_area,
      area: toArea(one(r.areas)),
      objectiveId: r.macro_id,
      objectiveTitle: one(r.macro_challenges)?.reto ?? null,
      year: r.year,
      target: r.meta_area,
      targetDescription: r.meta_desc,
      unit: null,
      owner: null,
      latest: toReport(l, r.id, l?.period_end ?? null),
      legacySource: "contribution",
    };
  });

  const fromOwn: Indicator[] = own.map((r) => {
    const l = ownLatest.get(r.id);
    return {
      id: r.id,
      name: r.indicador_area,
      description: r.reto_area,
      area: toArea(one(r.areas)),
      objectiveId: null,
      objectiveTitle: null,
      year: r.year,
      target: r.meta_value,
      targetDescription: r.meta_desc,
      unit: null,
      owner: null,
      latest: toReport(l, r.id, l?.report_date ?? null),
      legacySource: "own",
    };
  });

  return [...fromLinked, ...fromOwn];
}

/**
 * Historial completo de un indicador, agrupado por trimestre.
 * Es lo que hace posible el comparativo que hoy no existe.
 */
export async function getIndicatorHistory(
  indicatorId: string,
  source: Indicator["legacySource"],
): Promise<Report[]> {
  const supabase = await createSupabaseServerClient();

  const { data, error } =
    source === "contribution"
      ? await supabase
          .from("progress_updates")
          .select(
            "id,percent,traffic_light,current_value,comment,evidence_path,evidence_link,period_end",
          )
          .eq("contribution_id", indicatorId)
          .order("period_end", { ascending: false })
      : await supabase
          .from("area_own_updates")
          .select(
            "id,percent,traffic_light,current_value,comment,evidence_path,evidence_link,report_date",
          )
          .eq("indicator_id", indicatorId)
          .order("report_date", { ascending: false });

  if (error) throw new Error(`Historial: ${error.message}`);

  return (data ?? []).map((raw) => {
    const row = raw as Record<string, unknown>;
    const date = (row.period_end ?? row.report_date ?? null) as string | null;
    return toReport(
      {
        update_id: row.id as string,
        percent: row.percent as number | null,
        traffic_light: row.traffic_light as TrafficLight | null,
        current_value: row.current_value as number | null,
        comment: row.comment as string | null,
        evidence_path: row.evidence_path as string | null,
        evidence_link: row.evidence_link as string | null,
      },
      indicatorId,
      date,
    )!;
  });
}

/**
 * Un indicador con su contexto completo, para la pantalla de detalle.
 *
 * Devuelve null si no existe. NO comprueba permisos: eso lo hace la página
 * con `canAccessArea`, que puede decidir entre 404 y "no autorizado".
 */
export async function getIndicator(
  id: string,
  source: Indicator["legacySource"],
): Promise<(Indicator & { estado: string }) | null> {
  const supabase = await createSupabaseServerClient();

  if (source === "contribution") {
    const { data, error } = await supabase
      .from("area_contributions")
      .select(
        "id,year,reto_area,indicador_area,meta_area,meta_desc,unidad,estado,area_id,macro_id," +
          "areas(id,name,type,active),macro_challenges(reto,nombre_corto)",
      )
      .eq("id", id)
      .maybeSingle();

    if (error) throw new Error(`Indicador: ${error.message}`);
    if (!data) return null;

    const r = data as unknown as {
      id: string;
      year: number;
      reto_area: string;
      indicador_area: string;
      meta_area: number | null;
      meta_desc: string | null;
      unidad: string | null;
      estado: string | null;
      areas: JoinedArea | JoinedArea[];
      macro_id: string | null;
      macro_challenges: { reto: string; nombre_corto: string | null } | { reto: string; nombre_corto: string | null }[] | null;
    };

    const macro = one(r.macro_challenges);
    return {
      id: r.id,
      name: r.indicador_area,
      description: r.reto_area,
      area: toArea(one(r.areas)),
      objectiveId: r.macro_id,
      objectiveTitle: macro?.nombre_corto ?? macro?.reto ?? null,
      year: r.year,
      target: r.meta_area,
      targetDescription: r.meta_desc,
      unit: null,
      owner: null,
      latest: null,
      legacySource: "contribution",
      estado: r.estado ?? "activo",
    };
  }

  const { data, error } = await supabase
    .from("area_own_indicators")
    .select("id,year,reto_area,indicador_area,meta_value,meta_desc,unidad,area_id,areas(id,name,type,active)")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Indicador propio: ${error.message}`);
  if (!data) return null;

  const r = data as unknown as {
    id: string;
    year: number;
    reto_area: string;
    indicador_area: string;
    meta_value: number | null;
    meta_desc: string | null;
    areas: JoinedArea | JoinedArea[];
  };

  return {
    id: r.id,
    name: r.indicador_area,
    description: r.reto_area,
    area: toArea(one(r.areas)),
    objectiveId: null,
    objectiveTitle: null,
    year: r.year,
    target: r.meta_value,
    targetDescription: r.meta_desc,
    unit: null,
    owner: null,
    latest: null,
    legacySource: "own",
    estado: "activo",
  };
}

/** Años con datos, para el selector de periodo. */
export async function listYears(): Promise<number[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("area_contributions").select("year").eq("active", true);

  const years = new Set<number>([new Date().getFullYear()]);
  for (const r of (data ?? []) as Array<{ year: number }>) years.add(r.year);
  return [...years].sort((a, b) => b - a);
}
