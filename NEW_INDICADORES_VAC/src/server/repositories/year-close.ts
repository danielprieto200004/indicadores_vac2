/**
 * CIERRE Y APERTURA DE AÑO.
 *
 * Hoy esto no existe: en enero habría que volver a crear a mano 5 objetivos
 * y 111 asignaciones con sus enunciados de 40 palabras.
 *
 * La regla que gobierna todo el archivo: se hereda la ESTRUCTURA, nunca los
 * RESULTADOS. Objetivos, asignaciones y —si se pide— metas viajan al año
 * nuevo; reportes, evidencias y comentarios se quedan. Si los reportes se
 * copiaran, el avance de 2027 nacería contaminado con cifras de 2026 y
 * nadie podría distinguir lo hecho de lo heredado.
 */

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/server/supabase/server";
import { requireAdmin, ForbiddenError } from "@/server/auth/guards";
import { listIndicators } from "@/server/repositories/indicators";
import { listObjectives } from "@/server/repositories/objectives";
import { shortNameFor } from "@/lib/objective-names";
import type { YearStats } from "@/lib/year-close";
import type { Profile } from "@/server/domain";

// Los tipos y el cálculo puro viven en `lib/year-close` para que el asistente
// —que es un componente de cliente— pueda usarlos sin arrastrar este módulo.
export type { YearStats, InheritPreview } from "@/lib/year-close";
export { previewInherit } from "@/lib/year-close";

export async function getYearStats(profile: Profile, year: number): Promise<YearStats> {
  const supabase = await createSupabaseServerClient();

  const [indicators, objectives, plan] = await Promise.all([
    listIndicators({ ...profile, role: "admin" }, { year }),
    listObjectives({ ...profile, role: "admin" }, { year }),
    supabase.from("plan_years").select("status").eq("year", year).maybeSingle(),
  ]);

  const conReporte = indicators.filter((i) => i.latest);
  const promedio = conReporte.length
    ? Math.round(
        conReporte.reduce((s, i) => s + i.latest!.percent, 0) / conReporte.length,
      )
    : null;

  // El total de reportes se cuenta sobre las tablas, no sobre el último de
  // cada indicador: lo que se congela es la bitácora entera.
  const ids = indicators.filter((i) => i.legacySource === "contribution").map((i) => i.id);
  const idsPropios = indicators.filter((i) => i.legacySource === "own").map((i) => i.id);

  const [ca, cp] = await Promise.all([
    ids.length
      ? supabase
          .from("progress_updates")
          .select("id", { count: "exact", head: true })
          .in("contribution_id", ids)
      : Promise.resolve({ count: 0 }),
    idsPropios.length
      ? supabase
          .from("area_own_updates")
          .select("id", { count: "exact", head: true })
          .in("indicator_id", idsPropios)
      : Promise.resolve({ count: 0 }),
  ]);

  return {
    year,
    status: (plan.data?.status as YearStats["status"]) ?? "sin_registro",
    total: indicators.length,
    reports: (ca.count ?? 0) + (cp.count ?? 0),
    averagePercent: promedio,
    missing: indicators.length - conReporte.length,
    ownIndicators: idsPropios.length,
    objectives: objectives.map((o, index) => {
      const suyos = indicators.filter((i) => i.objectiveId === o.id);
      return {
        id: o.id,
        index,
        shortName: shortNameFor(o.title),
        title: o.title,
        indicators: suyos.length,
        areas: new Set(suyos.map((i) => i.area?.id).filter(Boolean)).size,
      };
    }),
    areaCount: new Set(indicators.map((i) => i.area?.id).filter(Boolean)).size,
  };
}

export type CloseResult = {
  objectivesCreated: number;
  assignmentsCreated: number;
  ownCreated: number;
};

/**
 * Ejecuta el cierre.
 *
 * El orden importa: primero se ABRE el año siguiente y solo después se
 * CIERRA el actual. Al revés, si la copia fallara a mitad de camino, el año
 * viejo quedaría cerrado y el nuevo a medias — nadie podría reportar en
 * ninguno de los dos.
 *
 * La copia vive en la función `abrir_anio` de la base (migración 018) y no
 * aquí: es idempotente y transaccional del lado de Postgres, así que un
 * segundo intento no duplica nada.
 */
export async function closeYear(args: {
  fromYear: number;
  toYear: number;
  objectiveIds: string[];
  includeOwn: boolean;
  copyTargets: boolean;
}): Promise<CloseResult> {
  const admin = await requireAdmin();
  const supabase = await createSupabaseServerClient();

  if (args.toYear <= args.fromYear) {
    throw new ForbiddenError("El año destino debe ser posterior al que se cierra");
  }
  if (args.objectiveIds.length === 0 && !args.includeOwn) {
    throw new ForbiddenError(
      "No seleccionaste nada para heredar. El año nuevo quedaría completamente vacío.",
    );
  }

  const { data: ya } = await supabase
    .from("plan_years")
    .select("status")
    .eq("year", args.fromYear)
    .maybeSingle();

  if (ya?.status === "cerrado") {
    throw new ForbiddenError(`El año ${args.fromYear} ya está cerrado.`);
  }

  // 1. Abrir el año siguiente copiando la estructura.
  const { data, error } = await supabase.rpc("abrir_anio", {
    _origen: args.fromYear,
    _destino: args.toYear,
    _copiar_metas: args.copyTargets,
    _objetivos: args.objectiveIds.length ? args.objectiveIds : null,
  });

  if (error) throw new Error(`No se pudo abrir ${args.toYear}: ${error.message}`);

  const fila = Array.isArray(data) ? data[0] : data;

  // 2. Solo ahora se cierra el año viejo.
  const { error: e2 } = await supabase
    .from("plan_years")
    .update({ status: "cerrado", closed_at: new Date().toISOString(), closed_by: admin.id })
    .eq("year", args.fromYear);

  if (e2) {
    throw new Error(
      `Se abrió ${args.toYear} pero no se pudo cerrar ${args.fromYear}: ${e2.message}. ` +
        "Ciérralo desde esta misma pantalla; la copia no se repetirá.",
    );
  }

  revalidatePath("/cierre");
  revalidatePath("/");
  revalidatePath("/indicadores");

  return {
    objectivesCreated: (fila?.objetivos_creados as number) ?? 0,
    assignmentsCreated: (fila?.asignaciones_creadas as number) ?? 0,
    ownCreated: (fila?.propios_creados as number) ?? 0,
  };
}
