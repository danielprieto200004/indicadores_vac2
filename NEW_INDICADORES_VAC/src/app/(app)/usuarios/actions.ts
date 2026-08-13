"use server";

import {
  approveUser,
  setUserRole,
  addUserArea,
  removeUserArea,
  setPrimaryArea,
  deleteUser,
} from "@/server/repositories/users";
import { ForbiddenError } from "@/server/auth/guards";
import type { Role } from "@/server/domain";

export type Resultado = { ok: true } | { ok: false; error: string };

/**
 * Cada acción revalida el rol dentro del repositorio. Nada de lo que llega
 * del formulario otorga permisos: solo dice sobre qué fila actuar.
 *
 * Todas se declaran como `async function` y no como constantes flecha: Next
 * exige que una Server Action exportada sea una función async declarada, y
 * el typecheck no lo detecta porque es una regla del framework, no de
 * TypeScript. Falla al compilar.
 */
async function correr(fn: () => Promise<void>): Promise<Resultado> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: e.message };
    return { ok: false, error: e instanceof Error ? e.message : "Error desconocido" };
  }
}

export async function aprobarUsuario(
  id: string,
  areaId: string | null,
  rol: "member" | "admin",
): Promise<Resultado> {
  return correr(() => approveUser(id, areaId, rol));
}

export async function cambiarRol(id: string, rol: Role): Promise<Resultado> {
  return correr(() => setUserRole(id, rol));
}

export async function agregarArea(id: string, areaId: string): Promise<Resultado> {
  return correr(() => addUserArea(id, areaId));
}

export async function quitarArea(id: string, areaId: string): Promise<Resultado> {
  return correr(() => removeUserArea(id, areaId));
}

export async function marcarPrincipal(id: string, areaId: string): Promise<Resultado> {
  return correr(() => setPrimaryArea(id, areaId));
}

export async function eliminarUsuario(id: string): Promise<Resultado> {
  return correr(() => deleteUser(id));
}
