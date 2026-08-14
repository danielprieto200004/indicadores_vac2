import { requireAdmin } from "@/server/auth/guards";
import { assistantStatus } from "@/server/ai/assistant";
import { Chat } from "@/components/asistente/chat";

export const metadata = { title: "Asistente" };

export default async function AsistentePage() {
  await requireAdmin();
  const estado = assistantStatus();

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <div className="text-xs text-tx-2">Gestión</div>
        <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Asistente</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
          Pregunta en lenguaje normal cómo va un área, una persona o un objetivo. Responde solo
          con lo que está reportado en la plataforma: si un dato no existe, lo dice en vez de
          suponerlo.
        </p>
      </div>

      <Chat habilitado={estado.configured} motivo={estado.reason} />

      <div className="px-6 py-6 text-xs leading-relaxed text-tx-3">
        Para responder, el estado del plan —cifras y observaciones, sin datos personales de
        estudiantes— viaja cifrado a un servicio de Anthropic, se procesa y se descarta. No se
        usa para entrenar modelos.
      </div>
    </>
  );
}
