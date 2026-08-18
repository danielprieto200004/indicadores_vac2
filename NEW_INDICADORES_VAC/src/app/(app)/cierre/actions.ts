"use server";

import { closeYear, type CloseResult } from "@/server/repositories/year-close";
import { ForbiddenError } from "@/server/auth/guards";

export type CierreResultado = { ok: true; data: CloseResult } | { ok: false; error: string };

/**
 * Ejecuta el cierre de año.
 *
 * Es la acción más destructiva de la plataforma: deja un año en solo lectura
 * y crea más de cien registros. Por eso el repositorio vuelve a comprobar
 * rol de administrador, que el año no esté ya cerrado, y que se haya
 * seleccionado algo — nada de eso se da por bueno desde el formulario.
 */
export async function ejecutarCierre(args: {
  fromYear: number;
  toYear: number;
  objectiveIds: string[];
  includeOwn: boolean;
  copyTargets: boolean;
}): Promise<CierreResultado> {
  try {
    const data = await closeYear(args);
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: e.message };
    return { ok: false, error: e instanceof Error ? e.message : "Error desconocido" };
  }
}
