"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";

import { createSupabaseServerClient } from "@/lib/supabase/server";

function asText(v: FormDataEntryValue | null) {
  return typeof v === "string" ? v.trim() : "";
}

function asNumberOrNull(v: FormDataEntryValue | null) {
  const s = asText(v);
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function asIntOrNull(v: FormDataEntryValue | null) {
  const n = asNumberOrNull(v);
  if (n === null) return null;
  return Math.trunc(n);
}

/**
 * Exige que quien invoca sea administrador, y devuelve su usuario.
 *
 * Las Server Actions son invocables por CUALQUIER cliente autenticado que
 * conozca su identificador: no basta con que el botón solo se pinte para un
 * admin. El resto de acciones de este archivo quedan protegidas por las
 * policies RLS de Postgres, pero las que usan la clave de servicio se saltan
 * RLS por diseño y deben comprobar el rol aquí de forma explícita.
 */
async function requireAdmin() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("No autenticado");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw new Error("No se pudo verificar el rol");
  if (profile?.role !== "admin") throw new Error("No autorizado");

  return user;
}

export async function adminCreateArea(formData: FormData) {
  const name = asText(formData.get("name"));
  const type = asText(formData.get("type"));
  if (!name || !type) throw new Error("Faltan campos");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("areas").insert({ name, type });
  if (error) throw new Error(error.message);

  revalidatePath("/app/admin/areas");
}

export async function adminCreateMacro(formData: FormData) {
  const area_responsable_text = asText(formData.get("area_responsable_text"));
  const reto = asText(formData.get("reto"));
  const indicador = asText(formData.get("indicador"));
  const indicator_kind_in = asText(formData.get("indicator_kind")) || "numerico";
  const indicator_kind = indicator_kind_in === "porcentaje" ? "porcentaje" : "numerico";
  const meta_1_value = asNumberOrNull(formData.get("meta_1_value"));
  const meta_1_desc = asText(formData.get("meta_1_desc")) || null;
  const meta_2_value = asNumberOrNull(formData.get("meta_2_value"));
  const meta_2_desc = asText(formData.get("meta_2_desc")) || null;
  const year = asIntOrNull(formData.get("year")) ?? new Date().getFullYear();
  if (!area_responsable_text || !reto || !indicador) throw new Error("Faltan campos");

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const payload = {
    area_responsable_text,
    reto,
    indicador,
    indicator_kind,
    meta_1_value,
    meta_1_desc,
    meta_2_value,
    meta_2_desc,
    year,
    created_by: user?.id ?? null,
  };

  const { error } = await supabase.from("macro_challenges").insert(payload);
  if (error) throw new Error(error.message);

  revalidatePath("/app/admin/macros");
}

export async function adminCreateContribution(formData: FormData) {
  const macro_id = asText(formData.get("macro_id"));
  const area_id = asText(formData.get("area_id"));
  const reto_area = asText(formData.get("reto_area"));
  const indicador_area = asText(formData.get("indicador_area"));
  const meta_area = asNumberOrNull(formData.get("meta_area"));
  const year = asIntOrNull(formData.get("year")) ?? new Date().getFullYear();
  if (!macro_id || !area_id || !reto_area || !indicador_area) throw new Error("Faltan campos");

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase.from("area_contributions").insert({
    macro_id,
    area_id,
    reto_area,
    indicador_area,
    meta_area,
    year,
    created_by: user?.id ?? null,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/app/admin/aportes");
}

export async function adminCreateAreaChallenges(formData: FormData) {
  const macro_id = asText(formData.get("macro_id"));
  const area_id = asText(formData.get("area_id"));
  const year = asIntOrNull(formData.get("year")) ?? new Date().getFullYear();
  const reto_area = asText(formData.get("reto_area"));

  const indicadores = formData.getAll("indicador_area").map((v) => asText(v));
  const metas = formData.getAll("meta_area").map((v) => asNumberOrNull(v));
  const metaDescs = formData.getAll("meta_desc").map((v) => asText(v) || null);

  const count = indicadores.length;
  if (!macro_id || !area_id || !reto_area || !count) throw new Error("Faltan campos");

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Para evitar choques de unicidad (macro_id, area_id, year, ordinal),
  // calculamos el siguiente ordinal disponible y asignamos en secuencia.
  const { data: maxRow, error: maxErr } = await supabase
    .from("area_contributions")
    .select("ordinal")
    .eq("macro_id", macro_id)
    .eq("area_id", area_id)
    .eq("year", year)
    .order("ordinal", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (maxErr) throw new Error(maxErr.message);
  const baseOrdinal = typeof maxRow?.ordinal === "number" ? maxRow.ordinal : 0;

  const rows = Array.from({ length: count }).map((_, i) => {
    const indicador_area = indicadores[i] ?? "";
    if (!indicador_area) {
      throw new Error("Cada indicador debe tener nombre");
    }

    return {
      macro_id,
      area_id,
      year,
      ordinal: baseOrdinal + i + 1,
      reto_area,
      indicador_area,
      meta_area: metas[i] ?? null,
      meta_desc: metaDescs[i] ?? null,
      created_by: user?.id ?? null,
    };
  });

  const { error } = await supabase.from("area_contributions").insert(rows);
  if (error) throw new Error(error.message);

  revalidatePath("/app/admin/aportes");
}

export async function adminUpdateAreaChallenge(formData: FormData) {
  const id = asText(formData.get("id"));
  const reto_area = asText(formData.get("reto_area"));
  const indicador_area = asText(formData.get("indicador_area"));
  const meta_area = asNumberOrNull(formData.get("meta_area"));
  const meta_desc = asText(formData.get("meta_desc")) || null;
  const ordinal = asIntOrNull(formData.get("ordinal"));

  if (!id || !reto_area || !indicador_area) throw new Error("Faltan campos");

  const supabase = await createSupabaseServerClient();

  const patch: Record<string, unknown> = {
    reto_area,
    indicador_area,
    meta_area,
    meta_desc,
  };
  if (ordinal !== null) patch.ordinal = ordinal;

  const { error } = await supabase.from("area_contributions").update(patch).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/app/admin/aportes");
}

export async function adminSetAreaChallengeActive(id: string, active: boolean) {
  if (!id) throw new Error("Falta id");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("area_contributions").update({ active }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/app/admin/aportes");
}

export async function adminApproveUser(formData: FormData) {
  const profile_id = asText(formData.get("profile_id"));
  const area_id = asText(formData.get("area_id"));
  const role = asText(formData.get("role")) || "member";
  if (!profile_id || !area_id) throw new Error("Faltan campos");

  const supabase = await createSupabaseServerClient();

  // 1) asignar rol
  const { error: e1 } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", profile_id);
  if (e1) throw new Error(e1.message);

  // 2) asignar área
  const { error: e2 } = await supabase
    .from("profile_areas")
    .insert({ profile_id, area_id, is_primary: true });
  if (e2) {
    // si ya existía, no fallamos fuerte (permite reintentos)
    const msg = (e2 as unknown as { code?: string }).code;
    if (msg !== "23505") throw new Error(e2.message);
  }

  revalidatePath("/app/admin/usuarios");
}

// --- Edición: Áreas ---
export async function adminUpdateArea(formData: FormData) {
  const id = asText(formData.get("id"));
  const name = asText(formData.get("name"));
  const type = asText(formData.get("type"));
  const activeRaw = formData.get("active");
  const active = activeRaw === "1" || activeRaw === "true" || activeRaw === "on";
  if (!id || !name || !type) throw new Error("Faltan campos");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("areas")
    .update({ name, type, active })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/app/admin/areas");
}

// --- Edición: Retos macro ---
export async function adminUpdateMacro(formData: FormData) {
  const id = asText(formData.get("id"));
  const area_responsable_text = asText(formData.get("area_responsable_text"));
  const reto = asText(formData.get("reto"));
  const indicador = asText(formData.get("indicador"));
  const indicator_kind_in = asText(formData.get("indicator_kind")) || "numerico";
  const indicator_kind = indicator_kind_in === "porcentaje" ? "porcentaje" : "numerico";
  const meta_1_value = asNumberOrNull(formData.get("meta_1_value"));
  const meta_1_desc = asText(formData.get("meta_1_desc")) || null;
  const meta_2_value = asNumberOrNull(formData.get("meta_2_value"));
  const meta_2_desc = asText(formData.get("meta_2_desc")) || null;
  const year = asIntOrNull(formData.get("year")) ?? new Date().getFullYear();
  if (!id || !area_responsable_text || !reto || !indicador) throw new Error("Faltan campos");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("macro_challenges")
    .update({
      area_responsable_text,
      reto,
      indicador,
      indicator_kind,
      meta_1_value,
      meta_1_desc,
      meta_2_value,
      meta_2_desc,
      year,
    })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/app/admin/macros");
}

// --- Edición: Usuarios (perfil + áreas) ---
export async function adminUpdateProfile(formData: FormData) {
  const profile_id = asText(formData.get("profile_id"));
  const full_name = asText(formData.get("full_name"));
  const role = asText(formData.get("role")) || "member";
  if (!profile_id) throw new Error("Falta perfil");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: full_name || null, role })
    .eq("id", profile_id);
  if (error) throw new Error(error.message);
  revalidatePath("/app/admin/usuarios");
}

export async function adminSetUserPrimaryArea(profile_id: string, area_id: string) {
  if (!profile_id || !area_id) throw new Error("Faltan campos");
  const supabase = await createSupabaseServerClient();
  // Quitar primary de todas las áreas del usuario
  await supabase
    .from("profile_areas")
    .update({ is_primary: false })
    .eq("profile_id", profile_id);
  // Marcar esta área como primary
  const { error } = await supabase
    .from("profile_areas")
    .update({ is_primary: true })
    .eq("profile_id", profile_id)
    .eq("area_id", area_id);
  if (error) throw new Error(error.message);
  revalidatePath("/app/admin/usuarios");
}

export async function adminAddUserArea(formData: FormData) {
  const profile_id = asText(formData.get("profile_id"));
  const area_id = asText(formData.get("area_id"));
  if (!profile_id || !area_id) throw new Error("Faltan campos");
  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("profile_areas")
    .select("profile_id")
    .eq("profile_id", profile_id)
    .eq("area_id", area_id)
    .maybeSingle();
  if (existing) throw new Error("El usuario ya tiene asignada esta área");
  const { error } = await supabase
    .from("profile_areas")
    .insert({ profile_id, area_id, is_primary: false });
  if (error) throw new Error(error.message);
  revalidatePath("/app/admin/usuarios");
}

export async function adminRemoveUserArea(profile_id: string, area_id: string) {
  if (!profile_id || !area_id) throw new Error("Faltan campos");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("profile_areas")
    .delete()
    .eq("profile_id", profile_id)
    .eq("area_id", area_id);
  if (error) throw new Error(error.message);
  revalidatePath("/app/admin/usuarios");
}

// --- Eliminar: Área (primero quitar asignaciones de usuarios) ---
export async function adminDeleteArea(id: string) {
  if (!id) throw new Error("Falta id");
  const supabase = await createSupabaseServerClient();
  await supabase.from("profile_areas").delete().eq("area_id", id);
  const { error } = await supabase.from("areas").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/app/admin/areas");
}

// --- Eliminar: Usuario (borra de Auth y cascada a profiles/profile_areas) ---
export async function adminDeleteUser(profileId: string) {
  if (!profileId) throw new Error("Falta id de usuario");

  // Esta acción usa la clave de servicio y por tanto se salta RLS:
  // la verificación de rol es la ÚNICA barrera.
  const caller = await requireAdmin();

  // Evita que un administrador se borre a sí mismo y deje el sistema
  // sin quien apruebe usuarios.
  if (caller.id === profileId) {
    throw new Error("No puedes eliminar tu propia cuenta");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Configuración de Supabase faltante");

  const admin = createClient(url, serviceKey);
  const { error } = await admin.auth.admin.deleteUser(profileId);
  if (error) throw new Error(error.message);

  revalidatePath("/app/admin/usuarios");
}

// --- Eliminar: Reto macro (cascada elimina aportes vinculados) ---
export async function adminDeleteMacro(id: string) {
  if (!id) throw new Error("Falta id");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("macro_challenges").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/app/admin/macros");
}

// --- Eliminar: Reto del área (aporte) ---
export async function adminDeleteAreaContribution(id: string) {
  if (!id) throw new Error("Falta id");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("area_contributions").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/app/admin/aportes");
}

