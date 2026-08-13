/**
 * REPOSITORIO DE REPORTES — el único camino de escritura de avances.
 *
 * Reglas que aplica y por qué:
 *
 *  · UN reporte por indicador por periodo. Lo garantiza el índice único de la
 *    migración 016; aquí se traduce en «si ya existe, se actualiza». Antes no
 *    había nada que lo impidiera y aparecieron tres reportes idénticos el
 *    mismo día en Currículo.
 *
 *  · La BITÁCORA se conserva. Actualizar el reporte del trimestre en curso NO
 *    toca los de trimestres anteriores: cada periodo guarda su observación y
 *    todas quedan visibles como historial. Fue el punto que el usuario tuvo
 *    que corregirme dos veces.
 *
 *  · El porcentaje se DERIVA cuando hay meta numérica. Si un indicador mide
 *    "120 convenios" y el área reporta 60, el avance es 50% y no lo que
 *    alguien escriba a mano.
 *
 *  · Un indicador en estado 'propuesto' no acepta reportes: todavía no está
 *    aprobado y su avance movería la cifra del objetivo macro.
 */

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/server/supabase/server";
import { assertAreaAccess, ForbiddenError } from "@/server/auth/guards";
import { computePercent, trafficLightFromPercent } from "@/lib/status";
import type { Indicator } from "@/server/domain";
import { getPeriod } from "@/server/repositories/periods";

export type SaveReportInput = {
  indicatorId: string;
  source: Indicator["legacySource"];
  periodId: string;
  /** Valor alcanzado. Se usa para derivar el avance cuando hay meta. */
  currentValue: number | null;
  /** Avance escrito a mano. Solo se usa si el indicador NO tiene meta numérica. */
  manualPercent: number | null;
  /** La observación de ESTA entrega. No reemplaza las anteriores. */
  comment: string;
  /** Rutas ya subidas al bucket `evidence`. */
  evidencePaths: string[];
  evidenceLinks: string[];
};

/** Lo mínimo del indicador que hace falta para validar y calcular. */
type IndicatorContext = {
  areaId: string;
  target: number | null;
  estado: string;
};

async function loadContext(
  indicatorId: string,
  source: Indicator["legacySource"],
): Promise<IndicatorContext> {
  const supabase = await createSupabaseServerClient();

  if (source === "contribution") {
    const { data, error } = await supabase
      .from("area_contributions")
      .select("area_id,meta_area,estado,active")
      .eq("id", indicatorId)
      .maybeSingle();

    if (error) throw new Error(`Indicador: ${error.message}`);
    if (!data) throw new Error("El indicador no existe");
    if (!data.active) throw new ForbiddenError("Este indicador está inactivo");

    return { areaId: data.area_id, target: data.meta_area, estado: data.estado ?? "activo" };
  }

  const { data, error } = await supabase
    .from("area_own_indicators")
    .select("area_id,meta_value,active")
    .eq("id", indicatorId)
    .maybeSingle();

  if (error) throw new Error(`Indicador propio: ${error.message}`);
  if (!data) throw new Error("El indicador no existe");
  if (!data.active) throw new ForbiddenError("Este indicador está inactivo");

  // Los indicadores propios no pasan por aprobación: son del área.
  return { areaId: data.area_id, target: data.meta_value, estado: "activo" };
}

export async function saveReport(input: SaveReportInput): Promise<{ reportId: string }> {
  const ctx = await loadContext(input.indicatorId, input.source);

  // 1. ¿Puede esta persona escribir sobre esta área?
  const profile = await assertAreaAccess(ctx.areaId);

  // 2. ¿El indicador está aprobado?
  if (ctx.estado !== "activo") {
    throw new ForbiddenError(
      "Este indicador todavía está en revisión. No se puede reportar avance hasta que un administrador lo apruebe.",
    );
  }

  // 3. ¿El periodo admite reportes?
  const period = await getPeriod(input.periodId);
  if (!period) throw new Error("El periodo no existe");
  if (period.status !== "open" && profile.role !== "admin") {
    throw new ForbiddenError(
      `El trimestre ${period.label} está cerrado. Solo un administrador puede registrar avances fuera de plazo.`,
    );
  }

  // 4. El avance se deriva de la meta cuando la hay.
  const percent = computePercent({
    meta: ctx.target,
    currentValue: input.currentValue,
    manualPercent: input.manualPercent,
  });
  const trafficLight = trafficLightFromPercent(percent);

  const comment = input.comment.trim();
  if (!comment) throw new Error("La observación es obligatoria: explica qué se hizo este trimestre");

  const evidencePath = input.evidencePaths.length ? JSON.stringify(input.evidencePaths) : null;
  const evidenceLink = input.evidenceLinks.length ? JSON.stringify(input.evidenceLinks) : null;

  const supabase = await createSupabaseServerClient();

  const common = {
    percent,
    current_value: input.currentValue,
    traffic_light: trafficLight,
    comment,
    evidence_path: evidencePath,
    evidence_link: evidenceLink,
    created_by: profile.id,
  };

  // 5. Upsert sobre la clave (indicador, periodo).
  //
  //    `onConflict` apunta al índice único de la migración 016. Es lo que
  //    convierte un segundo clic en «actualizar» en vez de «duplicar».
  const { data, error } =
    input.source === "contribution"
      ? await supabase
          .from("progress_updates")
          .upsert(
            {
              contribution_id: input.indicatorId,
              period_id: period.id,
              period_start: period.start,
              period_end: period.end,
              ...common,
            },
            { onConflict: "contribution_id,period_id" },
          )
          .select("id")
          .single()
      : await supabase
          .from("area_own_updates")
          .upsert(
            {
              indicator_id: input.indicatorId,
              period_id: period.id,
              report_date: period.end,
              ...common,
            },
            { onConflict: "indicator_id,period_id" },
          )
          .select("id")
          .single();

  if (error) throw new Error(`No se pudo guardar el reporte: ${error.message}`);

  revalidatePath("/indicadores");
  revalidatePath(`/indicadores/${input.source}/${input.indicatorId}`);
  revalidatePath("/");

  return { reportId: data.id as string };
}

/**
 * Reporte ya registrado para un periodo, si lo hay.
 * Sirve para que el formulario diga «vas a actualizar» en vez de «vas a crear».
 */
export async function getReportForPeriod(
  indicatorId: string,
  source: Indicator["legacySource"],
  periodId: string,
) {
  const supabase = await createSupabaseServerClient();

  const { data, error } =
    source === "contribution"
      ? await supabase
          .from("progress_updates")
          .select("id,percent,current_value,comment,evidence_path,evidence_link,created_at")
          .eq("contribution_id", indicatorId)
          .eq("period_id", periodId)
          .maybeSingle()
      : await supabase
          .from("area_own_updates")
          .select("id,percent,current_value,comment,evidence_path,evidence_link,created_at")
          .eq("indicator_id", indicatorId)
          .eq("period_id", periodId)
          .maybeSingle();

  if (error) throw new Error(`Reporte del periodo: ${error.message}`);
  return data;
}
