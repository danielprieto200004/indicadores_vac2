"use server";

import { requireAdmin } from "@/server/auth/guards";
import { askAssistant, type AssistantResult } from "@/server/ai/assistant";

/**
 * Consultar al asistente.
 *
 * `requireAdmin` va aquí y no solo en la página: una Server Action es
 * invocable por cualquier cliente autenticado que conozca su identificador,
 * y esta consulta expone el plan completo —incluidas las observaciones de
 * todas las áreas— a quien la llame.
 */
export async function preguntar(pregunta: string): Promise<AssistantResult> {
  const profile = await requireAdmin();
  return askAssistant(profile, pregunta);
}
