"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, Search, ArrowRight, HelpCircle } from "lucide-react";

import { consultar } from "@/app/(app)/asistente/actions";
import type { ResultadoConsulta, Respuesta } from "@/server/consultas/tipos";

type Turno = { pregunta: string; resultado: ResultadoConsulta };

const ATAJOS = [
  "¿Cómo va el plan?",
  "¿Qué áreas están en riesgo?",
  "¿Cuáles nunca han reportado?",
  "¿Qué falta por reportar?",
  "¿Qué reportes no tienen evidencia?",
  "¿Qué área va peor?",
];

/**
 * Consulta al plan.
 *
 * Cada respuesta se CALCULA con los datos, no se redacta. Por eso se muestra
 * como cifras y tablas y no como un párrafo: lo que se ve es exactamente lo
 * que está guardado, sin nada en medio que pueda resumirlo mal.
 *
 * Toda respuesta lleva su fuente al pie —de cuántos indicadores salió, qué
 * significa la cifra— porque un número sin su definición se malinterpreta.
 */
export function Chat() {
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [texto, setTexto] = useState("");
  const [pending, startTransition] = useTransition();
  const finRef = useRef<HTMLDivElement>(null);

  function enviar(pregunta: string) {
    const q = pregunta.trim();
    if (!q || pending) return;
    setTexto("");

    startTransition(async () => {
      const resultado = await consultar(q);
      setTurnos((t) => [...t, { pregunta: q, resultado }]);
      requestAnimationFrame(() => finRef.current?.scrollIntoView({ behavior: "smooth" }));
    });
  }

  return (
    <div className="flex min-h-[560px] flex-col">
      <div className="flex-1 space-y-6 overflow-y-auto bg-layer p-5">
        {turnos.length === 0 ? (
          <div className="py-4">
            <p className="max-w-2xl text-sm leading-relaxed text-tx-2">
              Pregunta por un área, una persona, un objetivo macro o el estado general. Las
              respuestas se calculan con los datos de la plataforma: cada cifra es la que está
              guardada.
            </p>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-tx-3">
              También puedes escribir una palabra suelta —«COIL», «convenios», «Scopus»— y la
              busco en los nombres de los indicadores y <b className="font-medium">dentro de los
              documentos adjuntos</b>.
            </p>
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
          turnos.map((t, i) => (
            <div key={i}>
              <div className="mb-3 flex justify-end">
                <div className="max-w-[80%] bg-azul-wash p-2.5 text-sm text-azul">{t.pregunta}</div>
              </div>
              {"noEntendida" in t.resultado ? (
                <NoEntendida sugerencias={t.resultado.sugerencias} onElegir={enviar} />
              ) : (
                <VistaRespuesta r={t.resultado} />
              )}
            </div>
          ))
        )}

        {pending ? (
          <div className="flex items-center gap-2 text-sm text-tx-3">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Consultando…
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
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-3 size-4 text-tx-3"
            aria-hidden="true"
          />
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="¿Cómo va Investigación?"
            aria-label="Pregunta"
            className="h-10 w-full border-0 border-b border-border-strong bg-layer-2 pl-9 pr-3 text-sm focus:border-azul focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={pending || !texto.trim()}
          className="inline-flex h-10 shrink-0 items-center gap-2 bg-azul px-4 text-sm text-white hover:bg-azul-claro disabled:opacity-40"
        >
          Consultar
        </button>
      </form>
    </div>
  );
}

function VistaRespuesta({ r }: { r: Respuesta }) {
  return (
    <div className="border-l-2 border-azul bg-layer-2 p-4">
      <h3 className="text-base font-semibold">{r.titulo}</h3>

      {r.parrafos.map((p, i) => (
        <p key={i} className="mt-2 max-w-3xl text-sm leading-relaxed text-tx-2">
          {p}
        </p>
      ))}

      {r.tabla ? (
        <div className="mt-3.5 max-h-[380px] overflow-auto border border-border bg-layer">
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr>
                {r.tabla.encabezados.map((h, i) => (
                  <th
                    key={h}
                    className={`sticky top-0 z-[1] border-b border-border-strong bg-layer-2 p-[8px_10px] text-[11px] font-semibold uppercase tracking-[.3px] text-tx-2 ${
                      r.tabla!.alineadas?.includes(i) ? "text-right" : "text-left"
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.tabla.filas.map((fila, i) => (
                <tr key={i} className="hover:bg-layer-hover">
                  {fila.map((celda, j) => (
                    <td
                      key={j}
                      className={`border-b border-border p-[8px_10px] align-top ${
                        r.tabla!.alineadas?.includes(j) ? "text-right tabular-nums" : ""
                      }`}
                    >
                      {celda ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11.5px] leading-relaxed text-tx-3">{r.fuente}</p>
        {r.enlace ? (
          <Link
            href={r.enlace.href}
            className="inline-flex shrink-0 items-center gap-1.5 text-[13px] text-azul-claro hover:underline"
          >
            {r.enlace.texto}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Cuando no entiende lo dice y ofrece lo que sí sabe.
 *
 * No devuelve la respuesta más parecida: contestar otra cosa es peor que
 * admitir que no se entendió, porque quien pregunta se lleva un dato que no
 * pidió creyendo que sí.
 */
function NoEntendida({
  sugerencias,
  onElegir,
}: {
  sugerencias: string[];
  onElegir: (q: string) => void;
}) {
  return (
    <div className="border-l-2 border-warn bg-warn-bg p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-warn-tx">
        <HelpCircle className="size-4" aria-hidden="true" />
        No entendí esa pregunta
      </div>
      <p className="mt-1.5 text-[13px] text-warn-tx">
        Prefiero decirlo a responderte otra cosa. Esto sí lo puedo contestar:
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {sugerencias.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onElegir(s)}
            className="border border-border-strong bg-layer px-3 py-1.5 text-[13px] hover:bg-layer-hover"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
