import { cache } from "react";

import { createSupabaseServerClient } from "@/server/supabase/server";
import type { Area, AreaType, Profile, Role } from "@/server/domain";

type ProfileAreaRow = {
  is_primary: boolean;
  areas: { id: string; name: string; type: string; active: boolean } | null;
};

/**
 * Sesión actual: usuario + perfil + áreas.
 *
 * Memoizado por request con `cache()`, así varios componentes pueden pedirla
 * sin multiplicar consultas.
 */
export const getSession = cache(async (): Promise<Profile | null> => {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: areaRows }] = await Promise.all([
    supabase.from("profiles").select("id,full_name,email,role").eq("id", user.id).maybeSingle(),
    supabase
      .from("profile_areas")
      .select("is_primary, areas(id,name,type,active)")
      .eq("profile_id", user.id),
  ]);

  const rows = (areaRows ?? []) as unknown as ProfileAreaRow[];
  const areas: Area[] = rows
    .map((r) => r.areas)
    .filter((a): a is NonNullable<ProfileAreaRow["areas"]> => Boolean(a))
    .map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type as AreaType,
      active: a.active,
    }));

  const primaryRow = rows.find((r) => r.is_primary && r.areas);
  const primaryArea = primaryRow?.areas
    ? areas.find((a) => a.id === primaryRow.areas!.id) ?? null
    : (areas[0] ?? null);

  return {
    id: user.id,
    fullName: profile?.full_name ?? null,
    email: profile?.email ?? user.email ?? null,
    role: (profile?.role as Role) ?? "pending",
    areas,
    primaryArea,
  };
});
