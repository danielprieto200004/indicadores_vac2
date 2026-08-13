"use server";

import { saveReport } from "@/server/repositories/reports";
import { ForbiddenError } from "@/server/auth/guards";

export type ReportActionResult = { ok: true; reportId: string } | { ok: false; error: string };

/**
 * Guarda el avance de un trimestre.
 *
 * Las Server Actions son invocables por cualquier cliente autenticado que
 * conozca su identificador, así que NADA de lo que llega aquí se da por bueno:
 * `saveReport` vuelve a resolver el área del indicador desde la base y
 * comprueba pertenencia, estado de aprobación y apertura del periodo. Los
 * campos del formulario solo aportan datos, nunca permisos.
 */
export async function guardarReporte(input: {
  indicatorId: string;
  source: "contribution" | "own";
  periodId: string;
  currentValue: number | null;
  manualPercent: number | null;
  comment: string;
  evidencePaths: string[];
  evidenceLinks: string[];
}): Promise<ReportActionResult> {
  try {
    const { reportId } = await saveReport(input);
    return { ok: true, reportId };
  } catch (e) {
    // Un ForbiddenError lleva un mensaje escrito para que lo lea una persona;
    // el resto se resume para no filtrar detalles de la base.
    if (e instanceof ForbiddenError) return { ok: false, error: e.message };
    const msg = e instanceof Error ? e.message : "Error desconocido";
    return { ok: false, error: msg };
  }
}
