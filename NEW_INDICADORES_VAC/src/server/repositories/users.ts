/**
 * REPOSITORIO DE USUARIOS.
 *
 * Toda función que escribe empieza por `requireAdmin()`. No es redundante
 * con las policies RLS: una Server Action es invocable por cualquier cliente
 * autenticado que conozca su identificador, así que pintar el botón solo
 * para un admin no protege nada. Y cuando la base migre a Azure SQL —que no
 * tiene RLS— esta será la única barrera.
 *
 * El rol 'pending' es la puerta: una cuenta nueva entra ahí y no ve nada
 * hasta que un administrador la aprueba.
 *
 * Un MIEMBRO pertenece a una dirección o escuela y solo ve lo suyo. Un
 * ADMINISTRADOR pertenece a la Vicerrectoría Académica: su alcance es todo
 * el plan, así que no necesita área — y obligarlo a tener una lo metería en
 * una dependencia a la que no pertenece.
 */

import { revalidatePath } from "next/cache";

import { createSupabaseServerClient } from "@/server/supabase/server";
import { createSupabaseAdminClient } from "@/server/supabase/admin";
import { requireAdmin, ForbiddenError } from "@/server/auth/guards";
import type { Area, AreaType, Role } from "@/server/domain";

export type ManagedUser = {
  id: string;
  email: string | null;
  fullName: string | null;
  role: Role;
  createdAt: string | null;
  areas: (Area & { isPrimary: boolean })[];
};

type AreaJoin = {
  area_id: string;
  is_primary: boolean;
  areas: { id: string; name: string; type: string; active: boolean } | null;
};

export async function listUsers(): Promise<ManagedUser[]> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id,email,full_name,role,created_at,profile_areas(area_id,is_primary,areas(id,name,type,active))",
    )
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Usuarios: ${error.message}`);

  return ((data ?? []) as unknown[]).map((raw) => {
    const r = raw as Record<string, unknown>;
    const joins = (r.profile_areas ?? []) as AreaJoin[];
    return {
      id: r.id as string,
      email: (r.email as string) ?? null,
      fullName: (r.full_name as string) ?? null,
      role: (r.role as Role) ?? "pending",
      createdAt: (r.created_at as string) ?? null,
      areas: joins
        .filter((j) => j.areas)
        .map((j) => ({
          id: j.areas!.id,
          name: j.areas!.name,
          type: j.areas!.type as AreaType,
          active: j.areas!.active,
          isPrimary: j.is_primary,
        }))
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)),
    };
  });
}

/** Aprobar una cuenta: asigna el rol y, cuando corresponde, el área. */
export async function approveUser(
  profileId: string,
  areaId: string | null,
  role: Exclude<Role, "pending">,
): Promise<void> {
  await requireAdmin();
  if (!profileId) throw new Error("Falta el identificador de la cuenta");

  // El área es OBLIGATORIA para un miembro y OPCIONAL para un administrador.
  //
  // Un miembro sin área no puede hacer nada: todas las consultas se filtran
  // por área, así que entraría a una pantalla en blanco. Un administrador es
  // distinto: su alcance es la Vicerrectoría Académica completa y su rol le
  // da acceso a todo sin pasar por `profile_areas`. Pedirle un área lo
  // metería en una dirección o escuela a la que no pertenece.
  //
  // Que un admin PUEDA tener área sigue siendo útil: hay quien dirige un
  // área y además administra la plataforma. Pero es un dato suyo, no un
  // requisito.
  if (role === "member" && !areaId) {
    throw new ForbiddenError(
      "Un miembro necesita un área: sin ella la plataforma le queda en blanco.",
    );
  }

  const supabase = await createSupabaseServerClient();

  const { error: e1 } = await supabase.from("profiles").update({ role }).eq("id", profileId);
  if (e1) throw new Error(`No se pudo asignar el rol: ${e1.message}`);

  if (areaId) {
    const { error: e2 } = await supabase
      .from("profile_areas")
      .insert({ profile_id: profileId, area_id: areaId, is_primary: true });

    // 23505 = ya existía la asignación. No es un fallo: permite reintentar
    // una aprobación que quedó a medias.
    if (e2 && (e2 as { code?: string }).code !== "23505") {
      throw new Error(`No se pudo asignar el área: ${e2.message}`);
    }
  }

  revalidatePath("/usuarios");
}

export async function setUserRole(profileId: string, role: Role): Promise<void> {
  const admin = await requireAdmin();
  if (admin.id === profileId && role !== "admin") {
    throw new ForbiddenError(
      "No puedes quitarte a ti mismo el rol de administrador: quedarías sin acceso a esta pantalla.",
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("profiles").update({ role }).eq("id", profileId);
  if (error) throw new Error(`No se pudo cambiar el rol: ${error.message}`);

  revalidatePath("/usuarios");
}

export async function addUserArea(profileId: string, areaId: string): Promise<void> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase
    .from("profile_areas")
    .insert({ profile_id: profileId, area_id: areaId, is_primary: false });

  if (error && (error as { code?: string }).code !== "23505") {
    throw new Error(`No se pudo agregar el área: ${error.message}`);
  }
  revalidatePath("/usuarios");
}

export async function removeUserArea(profileId: string, areaId: string): Promise<void> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  // Un MIEMBRO no puede quedarse sin ninguna área: sería una cuenta activa
  // que no ve nada, indistinguible de un error para quien la usa.
  //
  // Un ADMINISTRADOR sí, y es lo normal: su alcance es la Vicerrectoría
  // completa. De hecho tres de los cuatro administradores actuales no tienen
  // área asignada y trabajan sin problema.
  const [{ data: actuales }, { data: perfil }] = await Promise.all([
    supabase.from("profile_areas").select("area_id").eq("profile_id", profileId),
    supabase.from("profiles").select("role").eq("id", profileId).maybeSingle(),
  ]);

  if (perfil?.role === "member" && (actuales?.length ?? 0) <= 1) {
    throw new ForbiddenError(
      "Es su única área y es un miembro: sin área no vería nada. Asígnale otra primero, o cámbialo a administrador.",
    );
  }

  const { error } = await supabase
    .from("profile_areas")
    .delete()
    .eq("profile_id", profileId)
    .eq("area_id", areaId);

  if (error) throw new Error(`No se pudo quitar el área: ${error.message}`);
  revalidatePath("/usuarios");
}

export async function setPrimaryArea(profileId: string, areaId: string): Promise<void> {
  await requireAdmin();
  const supabase = await createSupabaseServerClient();

  const { error: e1 } = await supabase
    .from("profile_areas")
    .update({ is_primary: false })
    .eq("profile_id", profileId);
  if (e1) throw new Error(e1.message);

  const { error: e2 } = await supabase
    .from("profile_areas")
    .update({ is_primary: true })
    .eq("profile_id", profileId)
    .eq("area_id", areaId);
  if (e2) throw new Error(e2.message);

  revalidatePath("/usuarios");
}

/**
 * Eliminar una cuenta.
 *
 * Es la única operación que usa la clave de servicio, porque borrar de
 * `auth.users` no se puede con la sesión del usuario. Por eso lleva dos
 * candados explícitos: rol de administrador y prohibición de borrarse a uno
 * mismo. Este era exactamente el hueco de la plataforma anterior: cualquier
 * miembro autenticado podía eliminar administradores.
 */
export async function deleteUser(profileId: string): Promise<void> {
  const admin = await requireAdmin();
  if (!profileId) throw new Error("Falta el identificador de la cuenta");
  if (admin.id === profileId) {
    throw new ForbiddenError("No puedes eliminar tu propia cuenta");
  }

  const service = createSupabaseAdminClient();
  const { error } = await service.auth.admin.deleteUser(profileId);
  if (error) throw new Error(`No se pudo eliminar la cuenta: ${error.message}`);

  revalidatePath("/usuarios");
}
