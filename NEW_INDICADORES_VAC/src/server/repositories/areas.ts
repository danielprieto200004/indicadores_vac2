/**
 * REPOSITORIO DE ÁREAS.
 *
 * Un área es una dirección o una escuela de la Rectoría Bogotá. Es la unidad
 * de autorización de toda la plataforma: quien pertenece a un área ve y
 * reporta lo de esa área, y nada más.
 */

import { createSupabaseServerClient } from "@/server/supabase/server";
import type { Area, AreaType, Profile } from "@/server/domain";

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
