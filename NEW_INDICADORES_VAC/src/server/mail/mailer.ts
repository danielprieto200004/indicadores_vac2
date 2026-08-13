import "server-only";

/**
 * ENVÍO DE CORREO.
 *
 * Detrás de una interfaz porque la decisión del proveedor todavía no está
 * tomada y no debe bloquear el resto: la lógica de a quién avisar ya
 * funciona y se puede revisar en pantalla sin enviar nada.
 *
 * Si no hay proveedor configurado, `send` NO falla en silencio ni finge
 * haber enviado: devuelve `disabled` y la interfaz lo dice. Un recordatorio
 * que se cree enviado y no llegó es peor que uno que nunca se intentó,
 * porque nadie sale a buscarlo.
 *
 * Hoy hay un adaptador para Resend, que se configura con una sola clave.
 * Enviar desde una dirección @uniminuto.edu exige verificar el dominio con
 * registros DNS —eso sí requiere a TI—; mientras tanto se puede enviar
 * desde el dominio de pruebas del proveedor para validar el flujo.
 */

export type MailMessage = {
  to: string;
  subject: string;
  /** Texto plano. El correo institucional lo entrega mejor que el HTML. */
  text: string;
};

export type SendResult =
  | { status: "sent"; id: string }
  | { status: "disabled"; reason: string }
  | { status: "error"; error: string };

/**
 * El motivo se escribe para quien USA la plataforma, no para quien la
 * programa: «Falta RESEND_API_KEY» no le dice nada a la persona de la
 * Vicerrectoría que abre esta pantalla. El detalle técnico va en `detail`,
 * que solo se registra en el servidor.
 */
export function mailerStatus(): {
  configured: boolean;
  from: string | null;
  reason?: string;
  detail?: string;
} {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;

  if (!key) {
    return {
      configured: false,
      from: null,
      reason:
        "Todavía no se ha conectado un servicio de correo, así que la plataforma no puede enviar por su cuenta",
      detail: "Falta RESEND_API_KEY",
    };
  }
  if (!from) {
    return {
      configured: false,
      from: null,
      reason: "Falta definir desde qué dirección se envían los correos",
      detail: "Falta MAIL_FROM",
    };
  }
  return { configured: true, from };
}

export async function send(msg: MailMessage): Promise<SendResult> {
  const estado = mailerStatus();
  if (!estado.configured) {
    return { status: "disabled", reason: estado.reason ?? "Correo no configurado" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: estado.from,
        to: [msg.to],
        subject: msg.subject,
        text: msg.text,
      }),
    });

    if (!res.ok) {
      const detalle = await res.text();
      return { status: "error", error: `${res.status}: ${detalle.slice(0, 200)}` };
    }

    const data = (await res.json()) as { id?: string };
    return { status: "sent", id: data.id ?? "" };
  } catch (e) {
    return { status: "error", error: e instanceof Error ? e.message : "Error de red" };
  }
}
