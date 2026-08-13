"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mail, Send, Copy, Check } from "lucide-react";

import { enviarRecordatorios } from "@/app/(app)/recordatorios/actions";

type Preview = { profileId: string; email: string; asunto: string; cuerpo: string; n: number };

/**
 * Panel de envío.
 *
 * Muestra el mensaje EXACTO que va a salir antes de enviarlo. Un recordatorio
 * se manda a personas reales una vez y no se puede recoger; ver el texto
 * primero es más barato que disculparse después.
 *
 * Cuando el correo no está configurado, el botón «Copiar» sigue sirviendo:
 * un administrador puede pegar el mensaje en su cliente de correo y mandarlo
 * a mano. Vale más que una pantalla bloqueada esperando una decisión de
 * infraestructura.
 */
export function SendPanel({
  previews,
  correoListo,
  motivo,
}: {
  previews: Preview[];
  correoListo: boolean;
  motivo?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [abierto, setAbierto] = useState<string | null>(previews[0]?.profileId ?? null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const actual = previews.find((p) => p.profileId === abierto) ?? previews[0];

  function enviar(soloA?: string) {
    setError(null);
    setResultado(null);
    startTransition(async () => {
      const res = await enviarRecordatorios(soloA);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const fallos = res.fallidos.length
        ? ` · ${res.fallidos.length} fallaron: ${res.fallidos.map((f) => f.email).join(", ")}`
        : "";
      setResultado(`Enviados ${res.enviados}${fallos}`);
      router.refresh();
    });
  }

  async function copiar(p: Preview) {
    await navigator.clipboard.writeText(`Asunto: ${p.asunto}\n\n${p.cuerpo}`);
    setCopiado(p.profileId);
    setTimeout(() => setCopiado(null), 2000);
  }

  if (previews.length === 0) return null;

  return (
    <>
      {!correoListo ? (
        <div className="border-l-2 border-azul bg-azul-wash p-3.5 text-sm text-azul">
          <div className="font-semibold">Los correos se envían a mano</div>
          <p className="mt-1 leading-relaxed">
            {motivo}. Abre cada persona en la lista, dale <b className="font-semibold">Copiar</b> y
            pega el mensaje en un correo nuevo desde tu cuenta de UNIMINUTO. Llega mejor así:
            reconocen tu dirección.
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Lista de destinatarios */}
        <div className="max-h-[520px] overflow-y-auto border-b border-border bg-layer lg:border-b-0 lg:border-r">
          {previews.map((p) => (
            <button
              key={p.profileId}
              type="button"
              onClick={() => setAbierto(p.profileId)}
              className={`block w-full border-b border-l-[3px] border-border p-3 text-left ${
                p.profileId === actual?.profileId
                  ? "border-l-azul bg-azul-wash"
                  : "border-l-transparent hover:bg-layer-hover"
              }`}
            >
              <div className="truncate text-[13px] font-medium">{p.email}</div>
              <div className="mt-0.5 text-[11.5px] text-tx-3">
                {p.n} {p.n === 1 ? "indicador" : "indicadores"} sin reportar
              </div>
            </button>
          ))}
        </div>

        {/* Vista previa del mensaje */}
        <div className="bg-layer p-4">
          {actual ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 text-xs text-tx-3">
                  Para <b className="font-medium text-tx-2">{actual.email}</b>
                </div>
                <button
                  type="button"
                  onClick={() => copiar(actual)}
                  className="inline-flex h-8 items-center gap-1.5 border border-border-strong px-3 text-xs hover:bg-layer-hover"
                >
                  {copiado === actual.profileId ? (
                    <>
                      <Check className="size-3.5 text-ok" aria-hidden="true" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" aria-hidden="true" />
                      Copiar
                    </>
                  )}
                </button>
              </div>

              <div className="mt-3 bg-layer-2 p-3.5">
                <div className="text-[13px] font-semibold">{actual.asunto}</div>
                <pre className="mt-2.5 whitespace-pre-wrap font-sans text-[13px] leading-[1.6] text-tx-2">
                  {actual.cuerpo}
                </pre>
              </div>

              {correoListo ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => enviar(actual.profileId)}
                    className="inline-flex h-10 items-center gap-2 border border-border-strong px-4 text-sm hover:bg-layer-hover disabled:opacity-50"
                  >
                    <Mail className="size-4" aria-hidden="true" />
                    Enviar solo a esta persona
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => enviar()}
                    className="inline-flex h-10 items-center gap-2 bg-azul px-4 text-sm text-white hover:bg-azul-claro disabled:opacity-50"
                  >
                    {pending ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="size-4" aria-hidden="true" />
                    )}
                    Enviar a los {previews.length}
                  </button>
                </div>
              ) : null}

              {resultado ? (
                <div className="mt-3 border-l-2 border-ok bg-ok-bg p-3 text-sm text-ok-tx">
                  {resultado}
                </div>
              ) : null}
              {error ? (
                <div role="alert" className="mt-3 border-l-2 border-danger bg-danger-bg p-3 text-sm text-danger-tx">
                  {error}
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
