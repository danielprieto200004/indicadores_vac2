/**
 * PROPUESTAS DE INDICADOR.
 *
 * Un área no puede sumar indicadores a un objetivo macro por su cuenta: el
 * avance del objetivo es el promedio de sus indicadores, así que agregar uno
 * mueve una cifra institucional. El área propone y un administrador aprueba.
 *
 * Un indicador PROPIO es distinto: no cuelga de ningún objetivo macro y no
 * afecta ninguna cifra institucional, así que el área lo crea y queda activo
 * de inmediato. Pedir aprobación ahí sería burocracia sin propósito.
 *
 * Esa asimetría es la regla central de este archivo.
 */

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/server/supabase/server";
import { assertAreaAccess, requireAdmin, ForbiddenError } from "@/server/auth/guards";
import type { Profile } from "@/server/domain";

export type ProposalState = "propuesto" | "activo" | "devuelto";

export type Proposal = {
  id: string;
  name: string;
  description: string | null;
  areaId: string;
  areaName: string;
  objectiveId: string | null;
  objectiveTitle: string | null;
  target: number | null;
  targetDescription: string | null;
  unit: string | null;
  year: number;
  estado: ProposalState;
  proposedBy: string | null;
  proposedByName: string | null;
  proposedAt: string | null;
  reviewNote: string | null;
};

/** Objetivos macro disponibles para asociar, sin el peso del rollup. */
export async function listObjectiveOptions(
  year: number,
): Promise<{ id: string; title: string; shortName: string | null }[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("macro_challenges")
    .select("id,reto,nombre_corto")
    .eq("year", year)
    .order("created_at");

  if (error) throw new Error(`Objetivos: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id as string,
    title: r.reto as string,
    shortName: (r.nombre_corto as string | null) ?? null,
  }));
}

export type ProposeInput = {
  areaId: string;
  /** null = indicador propio del área: no pasa por aprobación. */
  objectiveId: string | null;
  name: string;
  description: string;
  target: number | null;
  targetDescription: string | null;
  unit: string | null;
  year: number;
};

export async function proposeIndicator(
  input: ProposeInput,
): Promise<{ id: string; needsApproval: boolean }> {
  const profile = await assertAreaAccess(input.areaId);

  const name = input.name.trim();
  if (name.length < 10) {
    throw new Error("El nombre del indicador debe decir qué se mide. Escribe al menos una frase.");
  }
  if (input.target !== null && input.target <= 0) {
    throw new Error("La meta debe ser mayor que cero, o dejarse vacía si no es numérica.");
  }

  const supabase = await createSupabaseServerClient();

  // --- Indicador propio: queda activo de inmediato ---
  if (input.objectiveId === null) {
    const { data, error } = await supabase
      .from("area_own_indicators")
      .insert({
        area_id: input.areaId,
        reto_area: input.description.trim() || name,
        indicador_area: name,
        meta_value: input.target,
        meta_desc: input.targetDescription,
        unidad: input.unit,
        year: input.year,
        created_by: profile.id,
      })
      .select("id")
      .single();

    if (error) throw new Error(`No se pudo crear el indicador: ${error.message}`);
    revalidatePath("/indicadores");
    return { id: data.id as string, needsApproval: false };
  }

  // --- Aporte a un objetivo macro: queda en revisión ---
  //
  // Un admin que propone también pasa por 'propuesto' y luego aprueba en dos
  // pasos. Es a propósito: deja rastro de quién lo pidió y quién lo avaló,
  // aunque sea la misma persona.
  const { data, error } = await supabase
    .from("area_contributions")
    .insert({
      area_id: input.areaId,
      macro_id: input.objectiveId,
      reto_area: input.description.trim() || name,
      indicador_area: name,
      meta_area: input.target,
      meta_desc: input.targetDescription,
      unidad: input.unit,
      year: input.year,
      estado: "propuesto",
      propuesto_por: profile.id,
      propuesto_en: new Date().toISOString(),
      created_by: profile.id,
    })
    .select("id")
    .single();

  if (error) throw new Error(`No se pudo enviar la propuesta: ${error.message}`);

  revalidatePath("/indicadores");
  revalidatePath("/indicadores/propuestas");
  return { id: data.id as string, needsApproval: true };
}

/**
 * Propuestas pendientes de revisión.
 * Admin: todas. Miembro: solo las de sus áreas, para ver en qué van las suyas.
 */
export async function listProposals(profile: Profile): Promise<Proposal[]> {
  const supabase = await createSupabaseServerClient();

  let q = supabase
    .from("area_contributions")
    .select(
      "id,year,reto_area,indicador_area,meta_area,meta_desc,unidad,estado," +
        "propuesto_por,propuesto_en,nota_revision,area_id,macro_id," +
        "areas(id,name),macro_challenges(reto,nombre_corto)," +
        "propuesto:profiles!area_contributions_propuesto_por_fkey(full_name,email)",
    )
    .in("estado", ["propuesto", "devuelto"])
    .order("propuesto_en", { ascending: false });

  if (profile.role !== "admin") {
    const ids = profile.areas.map((a) => a.id);
    if (ids.length === 0) return [];
    q = q.in("area_id", ids);
  }

  const { data, error } = await q;
  if (error) throw new Error(`Propuestas: ${error.message}`);

  const one = <T,>(v: T | T[] | null | undefined): T | null =>
    Array.isArray(v) ? (v[0] ?? null) : (v ?? null);

  // El cliente de Supabase no puede inferir el tipo de un join con alias
  // (`propuesto:profiles!fk`), así que la fila llega sin forma. Se lee campo a
  // campo más abajo en vez de fingir un tipo que la librería no garantiza.
  return ((data ?? []) as unknown[]).map((raw) => {
    const r = raw as Record<string, unknown>;
    const area = one(r.areas as { id: string; name: string } | { id: string; name: string }[]);
    const macro = one(
      r.macro_challenges as { reto: string; nombre_corto: string | null } | { reto: string; nombre_corto: string | null }[] | null,
    );
    const autor = one(r.propuesto as { full_name: string | null; email: string | null } | { full_name: string | null; email: string | null }[] | null);

    return {
      id: r.id as string,
      name: r.indicador_area as string,
      description: (r.reto_area as string) ?? null,
      areaId: r.area_id as string,
      areaName: area?.name ?? "—",
      objectiveId: (r.macro_id as string) ?? null,
      objectiveTitle: macro?.nombre_corto ?? macro?.reto ?? null,
      target: (r.meta_area as number) ?? null,
      targetDescription: (r.meta_desc as string) ?? null,
      unit: (r.unidad as string) ?? null,
      year: r.year as number,
      estado: r.estado as ProposalState,
      proposedBy: (r.propuesto_por as string) ?? null,
      proposedByName: autor?.full_name ?? autor?.email ?? null,
      proposedAt: (r.propuesto_en as string) ?? null,
      reviewNote: (r.nota_revision as string) ?? null,
    };
  });
}

/** Aprobar: el indicador entra a contar para el objetivo macro. */
export async function approveProposal(id: string): Promise<void> {
  const admin = await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase
    .from("area_contributions")
    .update({
      estado: "activo",
      revisado_por: admin.id,
      revisado_en: new Date().toISOString(),
      nota_revision: null,
    })
    .eq("id", id)
    .eq("estado", "propuesto"); // no reactivar algo ya devuelto sin releerlo

  if (error) throw new Error(`No se pudo aprobar: ${error.message}`);

  revalidatePath("/indicadores");
  revalidatePath("/indicadores/propuestas");
  revalidatePath("/");
}

/** Devolver con una nota. El área puede corregir y volver a enviar. */
export async function returnProposal(id: string, note: string): Promise<void> {
  const admin = await requireAdmin();

  const nota = note.trim();
  if (!nota) {
    throw new ForbiddenError(
      "Escribe qué hay que ajustar. Devolver sin explicación deja al área adivinando.",
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("area_contributions")
    .update({
      estado: "devuelto",
      revisado_por: admin.id,
      revisado_en: new Date().toISOString(),
      nota_revision: nota,
    })
    .eq("id", id);

  if (error) throw new Error(`No se pudo devolver: ${error.message}`);

  revalidatePath("/indicadores");
  revalidatePath("/indicadores/propuestas");
}
