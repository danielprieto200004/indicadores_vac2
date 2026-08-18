/**
 * CORREGIR Y RETIRAR INDICADORES.
 *
 * Hasta ahora aquí se podía crear y reportar, pero no corregir: un error de
 * digitación en el nombre de un indicador obligaba a volver a la plataforma
 * anterior.
 *
 * Permisos, distintos según qué se toca:
 *
 *   · CORREGIR el texto y la meta lo hace el ÁREA. Es su indicador y es
 *     quien sabe si la meta quedó mal escrita.
 *
 *   · RETIRARLO lo hace solo un ADMINISTRADOR, porque saca al indicador del
 *     promedio de su objetivo macro y eso mueve una cifra institucional.
 *
 * Nada se BORRA: se desactiva. Un indicador con reportes es evidencia
 * institucional, y eliminarlo se llevaría por delante la bitácora de quienes
 * sí trabajaron.
 */

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/server/supabase/server";
import { requireAdmin, assertAreaAccess, ForbiddenError } from "@/server/auth/guards";

export type IndicatorSource = "contribution" | "own";

export type IndicatorEdit = {
  id: string;
  source: IndicatorSource;
  name: string;
  description: string;
  target: number | null;
  targetDescription: string | null;
  unit: string | null;
};

const tablaDe = (source: IndicatorSource) =>
  source === "contribution" ? "area_contributions" : "area_own_indicators";

/** Resuelve el área desde la BASE, nunca desde lo que mande el formulario. */
async function areaOf(id: string, source: IndicatorSource): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from(tablaDe(source))
    .select("area_id")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("El indicador no existe");
  return data.area_id as string;
}

export async function updateIndicator(input: IndicatorEdit): Promise<void> {
  await assertAreaAccess(await areaOf(input.id, input.source));

  const name = input.name.trim();
  if (name.length < 10) {
    throw new ForbiddenError(
      "El nombre debe decir qué se mide. Escribe al menos una frase completa.",
    );
  }
  if (input.target !== null && input.target <= 0) {
    throw new ForbiddenError("La meta debe ser mayor que cero, o quedar vacía.");
  }

  const supabase = await createSupabaseServerClient();

  const comunes = {
    indicador_area: name,
    reto_area: input.description.trim() || name,
    meta_desc: input.targetDescription?.trim() || null,
    unidad: input.unit?.trim() || null,
  };

  const { error } =
    input.source === "contribution"
      ? await supabase
          .from("area_contributions")
          .update({ ...comunes, meta_area: input.target })
          .eq("id", input.id)
      : await supabase
          .from("area_own_indicators")
          .update({ ...comunes, meta_value: input.target })
          .eq("id", input.id);

  if (error) throw new Error(`No se pudo guardar: ${error.message}`);

  revalidatePath("/indicadores");
  revalidatePath("/areas");
  revalidatePath("/reportes");
  revalidatePath("/");
}

/**
 * Retirar o reincorporar un indicador.
 *
 * `active = false`, jamás un DELETE. Sus reportes y evidencias siguen
 * existiendo y consultables en el histórico del año; lo que deja de ocurrir
 * es que cuente para el avance y que pida reporte cada trimestre.
 *
 * Por eso mismo es reversible: si se retiró por error, se vuelve a activar y
 * su bitácora aparece intacta.
 */
export async function setIndicatorActive(
  id: string,
  source: IndicatorSource,
  active: boolean,
): Promise<void> {
  await requireAdmin();

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from(tablaDe(source)).update({ active }).eq("id", id);
  if (error) throw new Error(`No se pudo actualizar: ${error.message}`);

  revalidatePath("/indicadores");
  revalidatePath("/areas");
  revalidatePath("/reportes");
  revalidatePath("/");
}
