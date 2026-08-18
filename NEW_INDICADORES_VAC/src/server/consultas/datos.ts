import "server-only";

/**
 * FOTOGRAFÍA PARA LAS CONSULTAS.
 *
 * Se arma una sola vez por pregunta y todas las respuestas se calculan
 * sobre ella. Así una consulta cuesta las mismas consultas a la base sin
 * importar qué se pregunte.
 */

import { listIndicators } from "@/server/repositories/indicators";
import { listObjectives } from "@/server/repositories/objectives";
import { getOpenPeriod, daysUntilClose, type ReportPeriod } from "@/server/repositories/periods";
import { createSupabaseServerClient } from "@/server/supabase/server";
import { shortNameFor } from "@/lib/objective-names";
import type { Profile } from "@/server/domain";
import type { TrafficLight } from "@/lib/status";

export type Ind = {
  id: string;
  source: "contribution" | "own";
  nombre: string;
  areaId: string;
  area: string;
  objetivoIdx: number | null;
  objetivo: string | null;
  meta: number | null;
  metaDesc: string | null;
  valor: number | null;
  porcentaje: number | null;
  estado: TrafficLight | null;
  periodo: string | null;
  quarter: number | null;
  observacion: string | null;
  evidencias: number;
  autor: string | null;
  reportoEnPeriodoAbierto: boolean;
};

export type Foto = {
  periodo: ReportPeriod | null;
  diasParaCierre: number | null;
  indicadores: Ind[];
  objetivos: { idx: number; nombre: string; titulo: string; medida: string }[];
  areas: string[];
  personas: string[];
};

export async function cargarFoto(profile: Profile): Promise<Foto> {
  const vistaAdmin: Profile = { ...profile, role: "admin" };

  const [indicators, objectives, periodo] = await Promise.all([
    listIndicators(vistaAdmin, {}),
    listObjectives(vistaAdmin, {}),
    getOpenPeriod(),
  ]);

  const supabase = await createSupabaseServerClient();
  const { data: autores } = await supabase
    .from("progress_updates")
    .select("contribution_id,created_at,profiles!progress_updates_created_by_fkey(full_name)")
    .order("created_at", { ascending: false });

  const autorPorInd = new Map<string, string>();
  for (const raw of (autores ?? []) as unknown[]) {
    const r = raw as Record<string, unknown>;
    const p = r.profiles as { full_name: string | null } | { full_name: string | null }[] | null;
    const nombre = (Array.isArray(p) ? p[0] : p)?.full_name;
    const id = r.contribution_id as string;
    if (nombre && !autorPorInd.has(id)) autorPorInd.set(id, nombre);
  }

  const idxDe = new Map(objectives.map((o, i) => [o.id, i]));

  const indicadores: Ind[] = indicators.map((i) => {
    const idx = i.objectiveId ? (idxDe.get(i.objectiveId) ?? null) : null;
    const l = i.latest;
    return {
      id: i.id,
      source: i.legacySource,
      nombre: i.name,
      areaId: i.area?.id ?? "",
      area: i.area?.name ?? "—",
      objetivoIdx: idx,
      objetivo: idx !== null ? shortNameFor(objectives[idx].title) : null,
      meta: i.target,
      metaDesc: i.targetDescription,
      valor: l?.value ?? null,
      porcentaje: l ? Math.round(l.percent) : null,
      estado: l?.status ?? null,
      periodo: l?.period?.label ?? null,
      quarter: l?.period?.quarter ?? null,
      observacion: l?.comment ?? null,
      evidencias: l?.evidence.length ?? 0,
      autor: autorPorInd.get(i.id) ?? null,
      reportoEnPeriodoAbierto:
        periodo !== null &&
        l?.period?.year === periodo.year &&
        l?.period?.quarter === periodo.quarter,
    };
  });

  return {
    periodo,
    diasParaCierre: periodo ? daysUntilClose(periodo) : null,
    indicadores,
    objetivos: objectives.map((o, idx) => ({
      idx,
      nombre: shortNameFor(o.title),
      titulo: o.title,
      medida: o.measure,
    })),
    areas: [...new Set(indicadores.map((i) => i.area))].filter((a) => a !== "—").sort(),
    personas: [...new Set(indicadores.map((i) => i.autor).filter(Boolean))].sort() as string[],
  };
}

/* ------------------------------ utilidades ----------------------------- */

export const promedio = (xs: number[]): number | null =>
  xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

export const conReporte = (xs: Ind[]) => xs.filter((i) => i.porcentaje !== null);

export const avanceDe = (xs: Ind[]) => promedio(conReporte(xs).map((i) => i.porcentaje!));

export const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

export const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

/** Valor sobre meta, escrito siempre igual. Nunca se mezcla con otra cifra. */
export function valorMeta(i: Ind): string {
  if (i.meta === null) return "sin meta numérica";
  if (i.valor === null) return `meta ${i.meta}${i.metaDesc ? ` ${i.metaDesc}` : ""}`;
  return `${i.valor} de ${i.meta}`;
}
