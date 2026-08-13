"use server";

import {
  proposeIndicator,
  approveProposal,
  returnProposal,
  type ProposeInput,
} from "@/server/repositories/proposals";
import { ForbiddenError } from "@/server/auth/guards";

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string };

function fail(e: unknown): { ok: false; error: string } {
  if (e instanceof ForbiddenError) return { ok: false, error: e.message };
  return { ok: false, error: e instanceof Error ? e.message : "Error desconocido" };
}

/**
 * Todas estas acciones revalidan permisos por dentro. Lo que llega del
 * formulario aporta datos, nunca autoridad: `proposeIndicator` comprueba
 * pertenencia al área y las de revisión exigen rol admin.
 */
export async function crearPropuesta(
  input: ProposeInput,
): Promise<ActionResult<{ id: string; needsApproval: boolean }>> {
  try {
    const data = await proposeIndicator(input);
    return { ok: true, data };
  } catch (e) {
    return fail(e);
  }
}

export async function aprobarPropuesta(id: string): Promise<ActionResult> {
  try {
    await approveProposal(id);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function devolverPropuesta(id: string, nota: string): Promise<ActionResult> {
  try {
    await returnProposal(id, nota);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
