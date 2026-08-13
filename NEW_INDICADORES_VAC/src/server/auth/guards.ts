import { redirect } from "next/navigation";

import { getSession } from "@/server/auth/session";
import type { Profile } from "@/server/domain";

/**
 * GUARDS DE AUTORIZACIÓN.
 *
 * Hoy la base (Supabase RLS) todavía filtra por debajo, así que esto es una
 * segunda barrera. Cuando la base sea Azure SQL —que no tiene RLS
 * equivalente— esta será la ÚNICA barrera. Por eso se escribe desde ahora
 * como si ya lo fuera: toda Server Action y todo Route Handler debe empezar
 * llamando a uno de estos.
 */

export class ForbiddenError extends Error {
  constructor(message = "No tienes permiso para realizar esta acción") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/** Exige sesión iniciada. Redirige a /login si no la hay. */
export async function requireUser(nextPath?: string): Promise<Profile> {
  const session = await getSession();
  if (!session) {
    const target = nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login";
    redirect(target);
  }
  return session;
}

/** Exige que la cuenta ya haya sido aprobada por un administrador. */
export async function requireMember(nextPath?: string): Promise<Profile> {
  const session = await requireUser(nextPath);
  if (session.role === "pending") redirect("/pendiente");
  return session;
}

/** Exige rol de administrador. */
export async function requireAdmin(nextPath?: string): Promise<Profile> {
  const session = await requireMember(nextPath);
  if (session.role !== "admin") redirect("/");
  return session;
}

/**
 * Exige pertenencia al área (los admin pasan siempre).
 * Lanza en vez de redirigir: se usa dentro de acciones, no de páginas.
 */
export async function assertAreaAccess(areaId: string): Promise<Profile> {
  const session = await requireMember();
  if (session.role === "admin") return session;
  if (!session.areas.some((a) => a.id === areaId)) {
    throw new ForbiddenError("No perteneces al área de este indicador");
  }
  return session;
}

/** ¿Puede este perfil ver/editar contenido de esta área? */
export function canAccessArea(profile: Profile, areaId: string): boolean {
  return profile.role === "admin" || profile.areas.some((a) => a.id === areaId);
}
