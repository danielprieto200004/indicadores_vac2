"use server";

import { requireAdmin, ForbiddenError } from "@/server/auth/guards";
import { buildReminderPlan, buildMessage } from "@/server/repositories/reminders";
import { send, mailerStatus } from "@/server/mail/mailer";

export type EnvioResultado =
  | { ok: true; enviados: number; fallidos: { email: string; error: string }[] }
  | { ok: false; error: string };

/**
 * Envía los recordatorios del corte.
 *
 * Recalcula el plan aquí en vez de recibirlo del formulario: entre que la
 * pantalla se pintó y alguien pulsó el botón, un área pudo haber reportado.
 * Confiar en la lista del cliente mandaría un recordatorio por algo que ya
 * está hecho, que es la forma más rápida de que la gente deje de leerlos.
 *
 * Se envía uno por uno y se reportan los fallos individualmente: si tres de
 * once rebotan, el administrador necesita saber cuáles.
 */
export async function enviarRecordatorios(soloA?: string): Promise<EnvioResultado> {
  try {
    await requireAdmin();

    const estado = mailerStatus();
    if (!estado.configured) {
      return {
        ok: false,
        error: `El correo no está configurado (${estado.reason}). Los recordatorios no se pueden enviar todavía.`,
      };
    }

    const plan = await buildReminderPlan();
    if (!plan.period) {
      return { ok: false, error: "No hay ningún trimestre abierto: no hay nada que recordar." };
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
    const destinatarios = soloA
      ? plan.recipients.filter((r) => r.profileId === soloA)
      : plan.recipients;

    let enviados = 0;
    const fallidos: { email: string; error: string }[] = [];

    for (const r of destinatarios) {
      const { asunto, cuerpo } = buildMessage(r, plan, appUrl);
      const res = await send({ to: r.email, subject: asunto, text: cuerpo });
      if (res.status === "sent") enviados++;
      else fallidos.push({ email: r.email, error: res.status === "error" ? res.error : res.reason });
    }

    return { ok: true, enviados, fallidos };
  } catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: e.message };
    return { ok: false, error: e instanceof Error ? e.message : "Error desconocido" };
  }
}
