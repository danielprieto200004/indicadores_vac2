"use server";

import {
  updateIndicator,
  setIndicatorActive,
  type IndicatorEdit,
  type IndicatorSource,
} from "@/server/repositories/editing";
import { ForbiddenError } from "@/server/auth/guards";

export type Resultado = { ok: true } | { ok: false; error: string };

/**
 * Los permisos se revalidan dentro del repositorio, que resuelve el área
 * desde la base. Lo que llega del formulario dice sobre qué fila actuar,
 * nunca con qué autoridad.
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

export async function guardarIndicador(input: IndicatorEdit): Promise<Resultado> {
  return correr(() => updateIndicator(input));
}

export async function cambiarEstadoIndicador(
  id: string,
  source: IndicatorSource,
  activo: boolean,
): Promise<Resultado> {
  return correr(() => setIndicatorActive(id, source, activo));
}
