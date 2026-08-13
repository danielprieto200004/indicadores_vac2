/**
 * RECORDATORIOS DE CORTE TRIMESTRAL.
 *
 * Responde una sola pregunta: a quién hay que avisarle y qué le falta.
 *
 * Se separa a propósito del envío. Saber quién está en mora es útil aunque
 * no haya servicio de correo configurado —un administrador puede verlo en
 * pantalla y llamar— y así la lógica se puede revisar sin mandar un solo
 * mensaje. Enviar es la parte que puede fallar, cuesta dinero y molesta a
 * gente real; calcular no.
 */

import { createSupabaseServerClient } from "@/server/supabase/server";
import { listIndicators } from "@/server/repositories/indicators";
import { getOpenPeriod, daysUntilClose, type ReportPeriod } from "@/server/repositories/periods";
import type { Profile } from "@/server/domain";

export type PendingItem = {
  indicatorId: string;
  source: "contribution" | "own";
  name: string;
  areaName: string;
};

export type Recipient = {
  profileId: string;
  email: string;
  fullName: string | null;
  areaNames: string[];
  pending: PendingItem[];
};

export type ReminderPlan = {
  period: ReportPeriod | null;
  daysLeft: number | null;
  recipients: Recipient[];
  /** Indicadores pendientes que no tienen a quién avisarle. */
  orphanAreas: { areaName: string; pending: number }[];
  totalPending: number;
};

/**
 * A quién avisarle.
 *
 * Se notifica a las personas del ÁREA, no a un responsable del indicador:
 * hoy un indicador pertenece a un área y no a una persona. La columna
 * `responsable_id` existe desde la migración 017 pero está vacía; cuando se
 * llene, este es el único archivo que cambia.
 */
export async function buildReminderPlan(): Promise<ReminderPlan> {
  const period = await getOpenPeriod();
  if (!period) {
    return { period: null, daysLeft: null, recipients: [], orphanAreas: [], totalPending: 0 };
  }

  const supabase = await createSupabaseServerClient();

  // Perfiles activos con sus áreas. Las cuentas 'pending' quedan fuera: no
  // pueden reportar, así que recordárselo sería ruido.
  const { data: perfiles, error } = await supabase
    .from("profiles")
    .select("id,email,full_name,role,profile_areas(area_id,areas(id,name))")
    .in("role", ["member", "admin"]);

  if (error) throw new Error(`Destinatarios: ${error.message}`);

  // Los indicadores se piden con vista de administrador para tener el
  // panorama completo; el reparto por persona se hace después.
  const vistaAdmin: Profile = {
    id: "sistema",
    fullName: null,
    email: null,
    role: "admin",
    areas: [],
    primaryArea: null,
  };
  const indicators = await listIndicators(vistaAdmin, {});

  const yaReporto = (i: (typeof indicators)[number]) =>
    i.latest?.period?.year === period.year && i.latest?.period?.quarter === period.quarter;

  const pendientes = indicators.filter((i) => !yaReporto(i) && i.area);

  const pendientesPorArea = new Map<string, PendingItem[]>();
  for (const i of pendientes) {
    const list = pendientesPorArea.get(i.area!.id) ?? [];
    list.push({
      indicatorId: i.id,
      source: i.legacySource,
      name: i.name,
      areaName: i.area!.name,
    });
    pendientesPorArea.set(i.area!.id, list);
  }

  /* --------------------------- destinatarios --------------------------- */
  const areasConDestinatario = new Set<string>();
  const recipients: Recipient[] = [];

  for (const raw of (perfiles ?? []) as unknown[]) {
    const p = raw as Record<string, unknown>;
    const email = (p.email as string) ?? "";
    if (!email) continue;

    const joins = (p.profile_areas ?? []) as {
      area_id: string;
      areas: { id: string; name: string } | null;
    }[];

    const suPendiente: PendingItem[] = [];
    const nombresArea: string[] = [];

    for (const j of joins) {
      if (!j.areas) continue;
      nombresArea.push(j.areas.name);
      areasConDestinatario.add(j.area_id);
      suPendiente.push(...(pendientesPorArea.get(j.area_id) ?? []));
    }

    // Solo se le escribe a quien tiene algo pendiente. Un correo que dice
    // "no tienes nada por hacer" enseña a la gente a ignorar los correos.
    if (suPendiente.length > 0) {
      recipients.push({
        profileId: p.id as string,
        email,
        fullName: (p.full_name as string) ?? null,
        areaNames: nombresArea,
        pending: suPendiente,
      });
    }
  }

  /* ---------------------- áreas sin nadie a quien avisar ---------------- */
  //
  // Es un hallazgo, no un detalle: un área con indicadores pendientes y sin
  // ninguna cuenta asociada nunca va a reportar, y nadie se entera. El envío
  // silencioso lo ocultaría; aquí se hace visible para el administrador.
  const orphanAreas = [...pendientesPorArea.entries()]
    .filter(([areaId]) => !areasConDestinatario.has(areaId))
    .map(([, items]) => ({ areaName: items[0].areaName, pending: items.length }))
    .sort((a, b) => b.pending - a.pending);

  return {
    period,
    daysLeft: daysUntilClose(period),
    recipients: recipients.sort((a, b) => b.pending.length - a.pending.length),
    orphanAreas,
    totalPending: pendientes.length,
  };
}

/* ------------------------------- mensaje ------------------------------- */

/**
 * El texto del recordatorio.
 *
 * Vive aquí y no en la plantilla de correo para que lo que se ve en la
 * pantalla de vista previa sea EXACTAMENTE lo que se envía. Dos versiones
 * del mismo texto se desincronizan a la primera corrección.
 */
export function buildMessage(r: Recipient, plan: ReminderPlan, appUrl: string) {
  const dias = plan.daysLeft;
  const nombre = r.fullName?.split(" ")[0] ?? "Hola";
  const n = r.pending.length;

  const urgencia =
    dias === null
      ? ""
      : dias < 0
        ? "El plazo ya venció."
        : dias === 0
          ? "El plazo vence hoy."
          : dias === 1
            ? "Queda 1 día."
            : `Quedan ${dias} días.`;

  const asunto =
    dias !== null && dias >= 0 && dias <= 3
      ? `Últimos días para reportar · ${n} ${n === 1 ? "indicador" : "indicadores"}`
      : `Recordatorio: ${n} ${n === 1 ? "indicador" : "indicadores"} sin reportar`;

  const cuerpo = [
    `${nombre},`,
    "",
    `${n === 1 ? "Tienes 1 indicador" : `Tienes ${n} indicadores`} sin reportar en ${plan.period?.label}. ${urgencia}`.trim(),
    "",
    ...r.pending.slice(0, 12).map((p) => `· ${p.name} (${p.areaName})`),
    ...(r.pending.length > 12 ? [`· y ${r.pending.length - 12} más`] : []),
    "",
    `Reporta aquí: ${appUrl}/indicadores?pendientes=1`,
    "",
    "Indicadores VAC · Vicerrectoría Académica",
  ].join("\n");

  return { asunto, cuerpo };
}
