/**
 * EDICIÓN DE INDICADORES Y OBJETIVOS.
 *
 * Es lo último que faltaba para poder apagar la plataforma anterior: hasta
 * ahora aquí se podía crear y reportar, pero no corregir.
 *
 * Regla de permisos, distinta según qué se toque:
 *
 *   · Un OBJETIVO MACRO es institucional. Solo un administrador lo edita:
 *     cambiar su enunciado o su meta altera el plan de desarrollo.
 *
 *   · Un INDICADOR pertenece a un área. Su área puede corregir el texto y la
 *     meta; solo un administrador puede desactivarlo o moverlo de objetivo,
 *     porque eso cambia a qué suma y por tanto una cifra institucional.
 *
 * Nada se BORRA de verdad: se desactiva. Un indicador con reportes es
 * evidencia institucional, y borrarlo se llevaría por delante la bitácora
 * de quienes sí trabajaron.
 */

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/server/supabase/server";
import {
  requireAdmin,
  assertAreaAccess,
  ForbiddenError,
} from "@/server/auth/guards";

/* ============================== INDICADORES ============================= */

export type IndicatorEdit = {
  id: string;
  source: "contribution" | "own";
  name: string;
  description: string;
  target: number | null;
  targetDescription: string | null;
  unit: string | null;
};

async function areaOf(
  id: string,
  source: IndicatorEdit["source"],
): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const tabla =
    source === "contribution" ? "area_contributions" : "area_own_indicators";
  const { data, error } = await supabase
    .from(tabla)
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
    throw new ForbiddenError("El nombre del indicador debe decir qué se mide.");
  }
  if (input.target !== null && input.target <= 0) {
    throw new ForbiddenError(
      "La meta debe ser mayor que cero, o quedar vacía.",
    );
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
  revalidatePath(`/indicadores/${input.source}/${input.id}`);
  revalidatePath("/areas");
  revalidatePath("/");
}

/**
 * Retirar un indicador del plan.
 *
 * Es `active = false`, no un DELETE. Sus reportes y evidencias siguen
 * existiendo y consultables en el histórico del año; lo que deja de ocurrir
 * es que cuente para el avance y que pida reporte cada trimestre.
 *
 * Solo un administrador: retirarlo cambia el promedio del objetivo macro.
 */
export async function setIndicatorActive(
  id: string,
  source: IndicatorEdit["source"],
  active: boolean,
): Promise<void> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();
  const tabla =
    source === "contribution" ? "area_contributions" : "area_own_indicators";

  const { error } = await supabase.from(tabla).update({ active }).eq("id", id);
  if (error) throw new Error(`No se pudo actualizar: ${error.message}`);

  revalidatePath("/indicadores");
  revalidatePath("/areas");
  revalidatePath("/");
}

/** Mover un indicador a otro objetivo macro, o convertirlo en propio del área. */
export async function moveIndicator(
  id: string,
  objectiveId: string | null,
): Promise<void> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  if (objectiveId === null) {
    throw new ForbiddenError(
      "Convertir un aporte en indicador propio implica moverlo de tabla. Retíralo y créalo de nuevo como propio.",
    );
  }

  const { error } = await supabase
    .from("area_contributions")
    .update({ macro_id: objectiveId })
    .eq("id", id);

  if (error) throw new Error(`No se pudo mover: ${error.message}`);

  revalidatePath("/indicadores");
  revalidatePath("/");
}

/* =============================== OBJETIVOS ============================== */

export type ObjectiveEdit = {
  id: string;
  /** Nombre de 2 a 4 palabras. Reemplaza al mapa de expresiones regulares. */
  shortName: string;
  title: string;
  measure: string;
  responsibleText: string;
  target1Value: number | null;
  target1Desc: string | null;
  target2Value: number | null;
  target2Desc: string | null;
};

/** Objetivos con todos sus campos crudos, para el formulario de edición. */
export async function listObjectivesForEdit(
  year: number,
): Promise<(ObjectiveEdit & { indicatorCount: number })[]> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("macro_challenges")
    .select(
      "id,nombre_corto,reto,indicador,area_responsable_text," +
        "meta_1_value,meta_1_desc,meta_2_value,meta_2_desc",
    )
    .eq("year", year)
    .order("created_at");

  if (error) throw new Error(`Objetivos: ${error.message}`);

  const filas = (data ?? []) as unknown as Record<string, unknown>[];
  const ids = filas.map((o) => o.id as string);
  const conteos = new Map<string, number>();

  if (ids.length) {
    const { data: contribs } = await supabase
      .from("area_contributions")
      .select("macro_id")
      .in("macro_id", ids)
      .eq("active", true);

    for (const c of (contribs ?? []) as { macro_id: string }[]) {
      conteos.set(c.macro_id, (conteos.get(c.macro_id) ?? 0) + 1);
    }
  }

  // La consulta mezcla columnas cuyo tipo el cliente no puede inferir, así
  // que la fila se lee campo a campo en vez de fingir una forma.
  return filas.map((o) => {
    return {
      id: o.id as string,
      shortName: (o.nombre_corto as string) ?? "",
      title: (o.reto as string) ?? "",
      measure: (o.indicador as string) ?? "",
      responsibleText: (o.area_responsable_text as string) ?? "",
      target1Value: (o.meta_1_value as number) ?? null,
      target1Desc: (o.meta_1_desc as string) ?? null,
      target2Value: (o.meta_2_value as number) ?? null,
      target2Desc: (o.meta_2_desc as string) ?? null,
      indicatorCount: conteos.get(o.id as string) ?? 0,
    };
  });
}

export async function updateObjective(input: ObjectiveEdit): Promise<void> {
  await requireAdmin();

  const title = input.title.trim();
  if (title.length < 20) {
    throw new ForbiddenError(
      "El enunciado del objetivo no puede quedar en una frase suelta.",
    );
  }

  const corto = input.shortName.trim();
  if (corto.length > 40) {
    throw new ForbiddenError(
      "El nombre corto es para mosaicos y encabezados: dos a cuatro palabras.",
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("macro_challenges")
    .update({
      nombre_corto: corto || null,
      reto: title,
      indicador: input.measure.trim(),
      area_responsable_text: input.responsibleText.trim(),
      meta_1_value: input.target1Value,
      meta_1_desc: input.target1Desc?.trim() || null,
      meta_2_value: input.target2Value,
      meta_2_desc: input.target2Desc?.trim() || null,
    })
    .eq("id", input.id);

  if (error)
    throw new Error(`No se pudo guardar el objetivo: ${error.message}`);

  revalidatePath("/");
  revalidatePath("/reportes");
  revalidatePath("/indicadores");
  revalidatePath("/areas");
}

/**
 * Eliminar un objetivo macro.
 *
 * Se niega si tiene indicadores colgando. La base los borraría en cascada y
 * con ellos toda su bitácora — decenas de reportes con sus observaciones y
 * evidencias — sin que nadie lo hubiera pedido.
 */
export async function deleteObjective(id: string): Promise<void> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { count } = await supabase
    .from("area_contributions")
    .select("id", { count: "exact", head: true })
    .eq("macro_id", id);

  if ((count ?? 0) > 0) {
    throw new ForbiddenError(
      `Este objetivo tiene ${count} indicadores asignados. Muévelos a otro objetivo o retíralos antes de eliminarlo: borrarlo se llevaría también todos sus reportes.`,
    );
  }

  const { error } = await supabase
    .from("macro_challenges")
    .delete()
    .eq("id", id);
  if (error) throw new Error(`No se pudo eliminar: ${error.message}`);

  revalidatePath("/");
  revalidatePath("/reportes");
}
