import { CircleCheck, TriangleAlert, Lock, Mail } from "lucide-react";

import { requireAdmin } from "@/server/auth/guards";
import { buildReminderPlan, buildMessage } from "@/server/repositories/reminders";
import { mailerStatus } from "@/server/mail/mailer";
import { SendPanel } from "@/components/recordatorios/send-panel";
import { Cell, Grid, SectionBar } from "@/components/ui/bits";

export const metadata = { title: "Recordatorios" };

export default async function RecordatoriosPage() {
  await requireAdmin();

  const plan = await buildReminderPlan();
  const correo = mailerStatus();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";

  const previews = plan.recipients.map((r) => {
    const { asunto, cuerpo } = buildMessage(r, plan, appUrl);
    return {
      profileId: r.profileId,
      email: r.email,
      asunto,
      cuerpo,
      n: r.pending.length,
    };
  });

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <div className="text-xs text-tx-2">Gestión</div>
        <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Recordatorios del corte</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
          Quién no ha reportado en el trimestre abierto y qué le falta. Solo se le escribe a quien
          tiene algo pendiente.
        </p>
      </div>

      {!plan.period ? (
        <Cell className="flex items-start gap-3 border-t border-border text-sm text-tx-2">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          No hay ningún trimestre abierto, así que no hay nada que recordar. Abre uno desde el
          cierre de año.
        </Cell>
      ) : (
        <>
          <div className="border-b border-border bg-azul-wash px-6 py-3 text-[13px] text-azul">
            Trimestre <b className="font-semibold">{plan.period.label}</b>
            {plan.daysLeft !== null ? (
              plan.daysLeft >= 0 ? (
                <>
                  {" "}
                  · cierra en <b className="font-semibold">{plan.daysLeft}</b>{" "}
                  {plan.daysLeft === 1 ? "día" : "días"}
                </>
              ) : (
                <>
                  {" "}
                  · <b className="font-semibold">el plazo venció hace {-plan.daysLeft} días</b>
                </>
              )
            ) : null}
          </div>

          <Grid className="grid-cols-2 md:grid-cols-3">
            <Cell>
              <div className="text-xs text-tx-3">Indicadores sin reportar</div>
              <div className="mt-1 text-[32px] font-normal leading-none tabular-nums">
                {plan.totalPending}
              </div>
            </Cell>
            <Cell>
              <div className="text-xs text-tx-3">Personas por notificar</div>
              <div className="mt-1 text-[32px] font-normal leading-none tabular-nums">
                {plan.recipients.length}
              </div>
            </Cell>
            {/*
              Enviar a mano es una decisión tomada, no una falla: mostrarlo en
              naranja de advertencia haría que un administrador crea que algo
              está roto y vaya a buscar quién lo arregla.
            */}
            <Cell>
              <div className="text-xs text-tx-3">Forma de envío</div>
              <div className="mt-1.5 text-sm">
                {correo.configured ? (
                  <span className="inline-flex items-center gap-1.5 text-ok-tx">
                    <CircleCheck className="size-4" aria-hidden="true" />
                    Automático
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-tx-2">
                    <Mail className="size-4" aria-hidden="true" />
                    Manual
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs text-tx-3">
                {correo.configured
                  ? "La plataforma los manda sola"
                  : "Copias el mensaje y lo envías tú"}
              </div>
            </Cell>
          </Grid>

          {/*
            Un área con pendientes y sin ninguna cuenta asociada nunca va a
            reportar y nadie se entera. El envío automático lo ocultaría: no
            hay a quién escribirle, así que no falla nada. Por eso se muestra
            aparte y antes que la lista de correos.
          */}
          {plan.orphanAreas.length > 0 ? (
            <>
              <SectionBar title="Áreas sin nadie a quien avisar" hint="requieren acción manual" />
              <Cell>
                <p className="mb-2.5 text-xs text-tx-3">
                  Estas áreas tienen indicadores pendientes pero ninguna cuenta asignada. No van a
                  recibir el recordatorio y no van a reportar. Asígnales un usuario desde Usuarios.
                </p>
                <ul className="space-y-1.5">
                  {plan.orphanAreas.map((a) => (
                    <li key={a.areaName} className="flex items-baseline gap-2 text-sm">
                      <TriangleAlert className="size-3.5 shrink-0 text-warn" aria-hidden="true" />
                      <span>{a.areaName}</span>
                      <span className="text-xs text-tx-3">
                        {a.pending} {a.pending === 1 ? "pendiente" : "pendientes"}
                      </span>
                    </li>
                  ))}
                </ul>
              </Cell>
            </>
          ) : null}

          {plan.recipients.length === 0 ? (
            <Cell className="flex items-center gap-3 border-t border-border text-sm text-tx-2">
              <CircleCheck className="size-5 shrink-0 text-ok" aria-hidden="true" />
              Nadie tiene indicadores pendientes en este trimestre.
            </Cell>
          ) : (
            <>
              <SectionBar
                title="Mensajes por enviar"
                hint={`${plan.recipients.length} destinatarios`}
              />
              <SendPanel
                previews={previews}
                correoListo={correo.configured}
                motivo={correo.reason}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
