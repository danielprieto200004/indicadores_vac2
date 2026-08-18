import { requireAdmin } from "@/server/auth/guards";
import { Chat } from "@/components/asistente/chat";

export const metadata = { title: "Consultas" };

export default async function AsistentePage() {
  await requireAdmin();

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <div className="text-xs text-tx-2">Gestión</div>
        <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Consultas</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
          Pregunta por un área, una persona, un objetivo o el estado general. Cada respuesta se
          calcula con los datos de la plataforma —no la escribe una inteligencia artificial— así
          que las cifras son exactamente las que están guardadas.
        </p>
      </div>

      <Chat />
    </>
  );
}
