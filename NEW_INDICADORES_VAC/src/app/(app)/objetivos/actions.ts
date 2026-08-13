"use server";

import {
  updateIndicator,
  setIndicatorActive,
  updateObjective,
  deleteObjective,
  type IndicatorEdit,
  type ObjectiveEdit,
} from "@/server/repositories/editing";
import { ForbiddenError } from "@/server/auth/guards";

export type Resultado = { ok: true } | { ok: false; error: string };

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

export async function retirarIndicador(
  id: string,
  source: "contribution" | "own",
  activo: boolean,
): Promise<Resultado> {
  return correr(() => setIndicatorActive(id, source, activo));
}

export async function guardarObjetivo(input: ObjectiveEdit): Promise<Resultado> {
  return correr(() => updateObjective(input));
}

export async function eliminarObjetivo(id: string): Promise<Resultado> {
  return correr(() => deleteObjective(id));
}
