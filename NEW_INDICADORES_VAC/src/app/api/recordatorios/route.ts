import { NextResponse } from "next/server";

import { buildReminderPlan, buildMessage } from "@/server/repositories/reminders";
import { send, mailerStatus } from "@/server/mail/mailer";

/**
 * Disparo automático de los recordatorios.
 *
 * Lo llama un programador externo, no un usuario. Por eso NO usa la sesión:
 * se autentica con un secreto compartido en la cabecera `Authorization`. Sin
 * ese secreto es un endpoint público que cualquiera podría usar para
 * bombardear a correos institucionales.
 *
 * Quién lo llama todavía está por decidir. Las opciones sin depender de TI:
 *   · pg_cron + pg_net desde la propia Supabase — no requiere nada nuevo;
 *   · un workflow programado de GitHub Actions;
 *   · Azure Logic Apps.
 *
 * Es idempotente en lo que importa: recalcula quién está pendiente en cada
 * llamada, así que si se ejecuta dos veces el mismo día no le escribe a
 * quien ya reportó entre una y otra.
 */
export async function POST(req: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) {
    return NextResponse.json(
      { error: "CRON_SECRET no configurado: el disparo automático está deshabilitado" },
      { status: 503 },
    );
  }

  const auth = req.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const correo = mailerStatus();
  if (!correo.configured) {
    return NextResponse.json({ error: correo.reason }, { status: 503 });
  }

  const plan = await buildReminderPlan();
  if (!plan.period) {
    return NextResponse.json({ enviados: 0, motivo: "Ningún trimestre abierto" });
  }

  // Solo se avisa dentro de una ventana razonable antes del cierre. Sin esto,
  // un programador diario mandaría el mismo correo noventa veces por
  // trimestre y la gente aprendería a archivarlo sin leerlo.
  const dias = plan.daysLeft;
  const ventana = [15, 7, 3, 1, 0];
  if (dias === null || !ventana.includes(dias)) {
    return NextResponse.json({
      enviados: 0,
      motivo: `Faltan ${dias} días; solo se avisa a ${ventana.join(", ")} días del cierre`,
    });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
  let enviados = 0;
  const fallidos: { email: string; error: string }[] = [];

  for (const r of plan.recipients) {
    const { asunto, cuerpo } = buildMessage(r, plan, appUrl);
    const res = await send({ to: r.email, subject: asunto, text: cuerpo });
    if (res.status === "sent") enviados++;
    else fallidos.push({ email: r.email, error: res.status === "error" ? res.error : res.reason });
  }

  return NextResponse.json({
    periodo: plan.period.label,
    diasParaElCierre: dias,
    enviados,
    fallidos,
    areasSinDestinatario: plan.orphanAreas,
  });
}
