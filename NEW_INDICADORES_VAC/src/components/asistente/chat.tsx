"use client";

import { useRef, useState, useTransition } from "react";
import { Loader2, Send, Sparkles, TriangleAlert } from "lucide-react";

import { preguntar } from "@/app/(app)/asistente/actions";

type Turno =
  | { rol: "usuario"; texto: string }
  | { rol: "asistente"; texto: string; cacheado: boolean }
  | { rol: "error"; texto: string };

const ATAJOS = [
  "¿Qué áreas están en riesgo?",
  "¿Cuáles indicadores no han reportado nunca?",
  "¿Qué objetivo macro está peor y por qué?",
  "Resume el trimestre en cinco líneas",
];

/**
 * Consulta al asistente.
 *
 * Las respuestas se muestran en un hilo pero cada pregunta va SOLA al
 * modelo, sin arrastrar las anteriores. Es deliberado: mantener el hilo
 * multiplicaría el costo en cada turno, y la pregunta típica aquí —«cómo va
 * tal área»— se responde sin necesitar lo anterior.
 *
 * Debajo de cada respuesta se muestra si el plan viajó cacheado. No es
 * decoración: es la señal de que la consulta costó centavos y no dólares, y
 * quien administre esto va a querer saberlo.
 */
export function Chat({ habilitado, motivo }: { habilitado: boolean; motivo?: string }) {
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [texto, setTexto] = useState("");
  const [pending, startTransition] = useTransition();
  const finRef = useRef<HTMLDivElement>(null);

  function enviar(pregunta: string) {
    const q = pregunta.trim();
    if (!q || pending) return;

    setTurnos((t) => [...t, { rol: "usuario", texto: q }]);
    setTexto("");

    startTransition(async () => {
      const res = await preguntar(q);
      setTurnos((t) => [
        ...t,
        res.ok
          ? { rol: "asistente", texto: res.answer, cacheado: res.costo.cache > 0 }
          : { rol: "error", texto: res.error },
      ]);
      requestAnimationFrame(() => finRef.current?.scrollIntoView({ behavior: "smooth" }));
    });
  }

  if (!habilitado) {
    return (
      <div className="border-l-2 border-warn bg-warn-bg p-4 text-sm text-warn-tx">
        <div className="font-semibold">El asistente no está disponible</div>
        <p className="mt-1 leading-relaxed">{motivo}</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-[520px] flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto bg-layer p-5">
        {turnos.length === 0 ? (
          <div className="py-6">
            <div className="flex items-center gap-2 text-sm text-tx-2">
              <Sparkles className="size-4 text-azul" aria-hidden="true" />
              Pregunta sobre el estado del plan. Responde con las cifras y las observaciones
              que las áreas reportaron.
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {ATAJOS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => enviar(a)}
                  className="border border-border-strong bg-layer-2 px-3 py-2 text-[13px] hover:bg-layer-hover"
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
        ) : (
          turnos.map((t, i) =>
            t.rol === "usuario" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[80%] bg-azul-wash p-3 text-sm text-azul">{t.texto}</div>
              </div>
            ) : t.rol === "error" ? (
              <div
                key={i}
                role="alert"
                className="border-l-2 border-danger bg-danger-bg p-3 text-sm text-danger-tx"
              >
                <TriangleAlert className="mr-1.5 inline size-4" aria-hidden="true" />
                {t.texto}
              </div>
            ) : (
              <div key={i}>
                <div className="whitespace-pre-line border-l-2 border-azul bg-layer-2 p-3.5 text-sm leading-relaxed">
                  {t.texto}
                </div>
                <div className="mt-1 text-[11px] text-tx-3">
                  {t.cacheado
                    ? "El plan viajó cacheado: esta consulta costó una fracción"
                    : "Primera consulta con estos datos"}
                </div>
              </div>
            ),
          )
        )}

        {pending ? (
          <div className="flex items-center gap-2 text-sm text-tx-3">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Leyendo el plan…
          </div>
        ) : null}

        <div ref={finRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar(texto);
        }}
        className="flex gap-2 border-t border-border bg-layer p-4"
      >
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="¿Cómo va Investigación?"
          aria-label="Pregunta"
          className="h-10 min-w-0 flex-1 border-0 border-b border-border-strong bg-layer-2 px-3 text-sm focus:border-azul focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending || !texto.trim()}
          className="inline-flex h-10 shrink-0 items-center gap-2 bg-azul px-4 text-sm text-white hover:bg-azul-claro disabled:opacity-40"
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="size-4" aria-hidden="true" />
          )}
          Preguntar
        </button>
      </form>
    </div>
  );
}
