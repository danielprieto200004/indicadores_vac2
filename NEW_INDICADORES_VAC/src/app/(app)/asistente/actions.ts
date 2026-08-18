"use server";

import { requireAdmin } from "@/server/auth/guards";
import { resolver } from "@/server/consultas/resolver";
import type { ResultadoConsulta } from "@/server/consultas/tipos";

/**
 * Resuelve una pregunta sobre el plan.
 *
 * `requireAdmin` va aquí y no solo en la página: una Server Action es
 * invocable por cualquier cliente autenticado que conozca su identificador,
 * y estas respuestas exponen el plan completo, incluidas las cifras de todas
 * las áreas.
 */
export async function consultar(pregunta: string): Promise<ResultadoConsulta> {
  const profile = await requireAdmin();

  const q = pregunta.trim();
  if (q.length < 3) {
    return { noEntendida: true, sugerencias: ["Escribe una pregunta un poco más larga."] };
  }

  return resolver(profile, q.slice(0, 300));
}
