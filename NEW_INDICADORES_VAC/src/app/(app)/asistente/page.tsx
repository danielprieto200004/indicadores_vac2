import { Download } from "lucide-react";

import { requireAdmin } from "@/server/auth/guards";
import { Chat } from "@/components/asistente/chat";

export const metadata = { title: "Consultas" };

export default async function AsistentePage() {
  await requireAdmin();

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 bg-layer px-6 pb-4 pt-5">
        <div>
          <div className="text-xs text-tx-2">Gestión</div>
          <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Consultas</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
            Pregunta por un área, una persona, un objetivo o el estado general. Cada respuesta se
            calcula con los datos de la plataforma —no la escribe una inteligencia artificial— así
            que las cifras son exactamente las que están guardadas.
          </p>
        </div>

        {/*
          Descarga en vez de IA integrada: no hay clave que mantener, no se
          paga por consulta, y quien exporta decide qué servicio lo lee y
          cuándo. La información sale solo cuando alguien lo decide.
        */}
        <a
          href="/api/informe-md"
          download
          className="inline-flex h-10 shrink-0 items-center gap-2 border border-border-strong px-4 text-sm hover:bg-layer-hover"
        >
          <Download className="size-4" aria-hidden="true" />
          Descargar para una IA
        </a>
      </div>

      <Chat />
    </>
  );
}
