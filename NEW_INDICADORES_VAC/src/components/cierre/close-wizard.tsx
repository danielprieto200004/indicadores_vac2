"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Check, X } from "lucide-react";

import { ejecutarCierre } from "@/app/(app)/cierre/actions";
import { previewInherit, type YearStats } from "@/lib/year-close";

const PASOS = [
  { t: "Revisar el año", d: "Qué queda sin reportar" },
  { t: "Elegir qué se hereda", d: "Objetivos, asignaciones y metas" },
  { t: "Confirmar", d: "Vista previa antes de ejecutar" },
];

/**
 * Asistente de cierre en tres pasos.
 *
 * Se parte en pasos porque es la acción menos reversible de la plataforma:
 * congela un año y crea más de cien registros. Un formulario único invitaría
 * a pulsar el botón sin leer; obligar a pasar por la revisión y el resumen
 * hace que la consecuencia se lea antes de aceptarla.
 *
 * Cada opción de las metas es un <div> con su <p> propio y un <label> que
 * solo envuelve el radio y su título. Ningún elemento depende de que el CSS
 * cambie su display por defecto — aunque los estilos no cargaran, el texto
 * seguiría legible y sin encabalgarse.
 */
export function CloseWizard({ stats, toYear }: { stats: YearStats; toYear: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [paso, setPaso] = useState(1);
  const [objetivos, setObjetivos] = useState<string[]>(stats.objectives.map((o) => o.id));
  const [propios, setPropios] = useState(true);
  const [metas, setMetas] = useState<"copiar" | "vacias">("copiar");
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<{ o: number; a: number; p: number } | null>(null);

  const preview = useMemo(
    () => previewInherit(stats, objetivos, propios),
    [stats, objetivos, propios],
  );

  function alternar(id: string) {
    setObjetivos((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function ejecutar() {
    setError(null);
    startTransition(async () => {
      const res = await ejecutarCierre({
        fromYear: stats.year,
        toYear,
        objectiveIds: objetivos,
        includeOwn: propios,
        copyTargets: metas === "copiar",
      });
      if (!res.ok) setError(res.error);
      else {
        setHecho({
          o: res.data.objectivesCreated,
          a: res.data.assignmentsCreated,
          p: res.data.ownCreated,
        });
        router.refresh();
      }
    });
  }

  /* ------------------------------ terminado ----------------------------- */
  if (hecho) {
    return (
      <div className="bg-layer p-6">
        <div className="max-w-2xl border-l-2 border-ok bg-ok-bg p-4">
          <div className="text-sm font-semibold text-ok-tx">
            {stats.year} cerrado · {toYear} abierto
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-tx-2">
            Se crearon <b className="font-semibold">{hecho.o} objetivos macro</b>,{" "}
            <b className="font-semibold">{hecho.a} asignaciones</b> y{" "}
            <b className="font-semibold">{hecho.p} indicadores propios</b> para {toYear}. El año{" "}
            {stats.year} queda en solo lectura: ya nadie puede reportar sobre él.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/indicadores")}
          className="mt-4 h-10 bg-azul px-5 text-sm text-white hover:bg-azul-claro"
        >
          Ver los indicadores de {toYear}
        </button>
      </div>
    );
  }

  return (
    <>
      {/* ------------------------------ pasos ----------------------------- */}
      <div className="flex flex-col gap-px border-b border-border bg-border sm:flex-row">
        {PASOS.map((x, k) => {
          const activo = paso === k + 1;
          const listo = paso > k + 1;
          return (
            <div key={x.t} className={`flex-1 p-[14px_18px] ${activo ? "bg-azul-wash" : "bg-layer"}`}>
              <div className="text-[13px] font-semibold">
                <span
                  className={`mr-2 inline-flex size-[22px] items-center justify-center text-xs font-semibold ${
                    activo
                      ? "bg-azul text-white"
                      : listo
                        ? "bg-ok text-white"
                        : "bg-border text-tx-2"
                  }`}
                >
                  {listo ? "✓" : k + 1}
                </span>
                {x.t}
              </div>
              <div className="ml-[30px] mt-[3px] text-[11.5px] text-tx-3">{x.d}</div>
            </div>
          );
        })}
      </div>

      {/* ------------------------------ paso 1 ---------------------------- */}
      {paso === 1 ? (
        <>
          <div className="border-b border-border bg-layer px-6 py-5">
            <h3 className="text-base font-semibold">Así cierra {stats.year}</h3>
            <p className="mb-3.5 mt-1 text-[13px] text-tx-2">
              Estas cifras quedan congeladas. Después del cierre nadie podrá reportar sobre este
              año.
            </p>
            <div className="grid grid-cols-2 gap-px border border-border bg-border md:grid-cols-4">
              {[
                { k: "Indicadores", v: stats.total },
                { k: "Reportes registrados", v: stats.reports },
                {
                  k: "Avance final",
                  v: stats.averagePercent === null ? "—" : `${stats.averagePercent}%`,
                },
                { k: "Sin reportar", v: stats.missing, c: "var(--danger-tx)" },
              ].map((x) => (
                <div key={x.k} className="bg-layer p-[14px_16px]">
                  <div className="text-[11.5px] text-tx-2">{x.k}</div>
                  <div
                    className="mt-1 text-[30px] font-light leading-[1.1] tabular-nums"
                    style={{ color: x.c }}
                  >
                    {x.v}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {stats.missing > 0 ? (
            <div className="border-b border-border bg-layer px-6 py-5">
              <div className="border-l-[3px] border-danger bg-danger-bg p-3.5 text-[13px] leading-[1.55] text-danger-tx">
                <b className="font-semibold">
                  {stats.missing} indicadores cerrarán sin ningún dato.
                </b>{" "}
                No es un error del sistema: esas áreas nunca reportaron. Al cerrar quedan así de
                forma permanente
                {stats.averagePercent !== null ? (
                  <>
                    {" "}
                    y el avance de {stats.averagePercent}% los cuenta con su última cifra conocida
                  </>
                ) : null}
                .
                <br />
                <br />
                Si prefieres darles plazo, no cierres todavía: avísales y vuelve a esta pantalla.
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {/* ------------------------------ paso 2 ---------------------------- */}
      {paso === 2 ? (
        <>
          <div className="border-b border-border bg-layer px-6 py-5">
            <h3 className="text-base font-semibold">Objetivos macro que continúan en {toYear}</h3>
            <p className="mb-3.5 mt-1 text-[13px] text-tx-2">
              Se copian con su enunciado, su indicador institucional y sus áreas asignadas. Podrás
              editarlos después.
            </p>

            <div className="border border-border">
              {stats.objectives.map((o) => {
                const on = objetivos.includes(o.id);
                return (
                  <label
                    key={o.id}
                    className={`grid cursor-pointer grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-3.5 border-b border-border p-[14px_16px] last:border-b-0 ${
                      on ? "" : "opacity-45"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => alternar(o.id)}
                      className="size-4 accent-azul"
                    />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium leading-[1.4]">{o.shortName}</div>
                      <div className="mt-[3px] text-xs leading-[1.5] text-tx-3">
                        {o.title.slice(0, 96)}…
                      </div>
                    </div>
                    <div className="text-[13px] tabular-nums text-tx-2">
                      {o.indicators} ind · {o.areas} áreas
                    </div>
                  </label>
                );
              })}

              <label
                className={`grid cursor-pointer grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-3.5 p-[14px_16px] ${
                  propios ? "" : "opacity-45"
                }`}
              >
                <input
                  type="checkbox"
                  checked={propios}
                  onChange={(e) => setPropios(e.target.checked)}
                  className="size-4 accent-azul"
                />
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium leading-[1.4]">
                    Indicadores propios de las áreas
                  </div>
                  <div className="mt-[3px] text-xs leading-[1.5] text-tx-3">
                    Los que cada área definió por su cuenta
                  </div>
                </div>
                <div className="text-[13px] tabular-nums text-tx-2">
                  {stats.ownIndicators} ind
                </div>
              </label>
            </div>
          </div>

          <div className="border-b border-border bg-layer px-6 py-5">
            <h3 className="text-base font-semibold">¿Qué pasa con las metas?</h3>
            <p className="mb-3.5 mt-1 text-[13px] text-tx-2">
              Los valores alcanzados nunca se copian. La pregunta es solo por las metas.
            </p>

            <div
              className={`mb-2.5 border-l-[3px] p-[16px_18px] ${
                metas === "copiar" ? "border-azul bg-azul-wash" : "border-transparent bg-layer-2"
              }`}
            >
              <label className="cursor-pointer text-sm font-semibold leading-[1.4]">
                <input
                  type="radio"
                  name="metas"
                  checked={metas === "copiar"}
                  onChange={() => setMetas("copiar")}
                  className="mr-2.5 align-[-1px] accent-azul"
                />
                Copiar las metas de {stats.year}
              </label>
              <p className="ml-[25px] mt-1.5 max-w-[78ch] text-[13px] leading-[1.55] text-tx-2">
                Útil si las metas son anuales y se repiten. Se pueden ajustar una por una después.
              </p>
            </div>

            <div
              className={`border-l-[3px] p-[16px_18px] ${
                metas === "vacias" ? "border-azul bg-azul-wash" : "border-transparent bg-layer-2"
              }`}
            >
              <label className="cursor-pointer text-sm font-semibold leading-[1.4]">
                <input
                  type="radio"
                  name="metas"
                  checked={metas === "vacias"}
                  onChange={() => setMetas("vacias")}
                  className="mr-2.5 align-[-1px] accent-azul"
                />
                Dejarlas en blanco
              </label>
              <p className="ml-[25px] mt-1.5 max-w-[78ch] text-[13px] leading-[1.55] text-tx-2">
                Obliga a que cada área redefina su meta antes del primer reporte. Más trabajo, pero
                evita arrastrar metas que ya no aplican.
              </p>
            </div>
          </div>
        </>
      ) : null}

      {/* ------------------------------ paso 3 ---------------------------- */}
      {paso === 3 ? (
        <>
          <div className="bg-azul p-[18px_22px] text-white">
            <div className="text-xs font-semibold uppercase tracking-[.32px] opacity-85">
              Esto es lo que va a pasar
            </div>
            <div className="mt-2 text-[18px] leading-[1.5]">
              Se crearán <b className="font-semibold">{preview.objectives} objetivos macro</b>,{" "}
              <b className="font-semibold">{preview.assignments} asignaciones</b> de indicador por
              área
              {preview.ownIndicators > 0 ? (
                <>
                  {" "}
                  y <b className="font-semibold">{preview.ownIndicators} indicadores propios</b>
                </>
              ) : null}{" "}
              para el año <b className="font-semibold">{toYear}</b>.
              <br />
              Total: <b className="font-semibold">{preview.total} registros</b>, con las metas{" "}
              <b className="font-semibold">
                {metas === "copiar" ? `copiadas de ${stats.year}` : "en blanco"}
              </b>
              .
            </div>
          </div>

          <div className="border-b border-border bg-layer px-6 py-5">
            <h3 className="mb-3.5 text-base font-semibold">Y esto es lo que NO se copia</h3>
            <div className="border border-border">
              {[
                {
                  t: `Los ${stats.reports} reportes de ${stats.year}`,
                  d: `${toYear} arranca en 0%. Si se copiaran, el avance del año nuevo nacería falseado.`,
                },
                {
                  t: "Las evidencias adjuntas",
                  d: `Siguen consultables en ${stats.year}, pero no se duplican.`,
                },
                {
                  t: "Los comentarios de cada entrega",
                  d: "Quedan en el historial del año que cierra.",
                },
              ].map((x) => (
                <div
                  key={x.t}
                  className="grid grid-cols-[26px_minmax(0,1fr)] items-start gap-3.5 border-b border-border p-[14px_16px] last:border-b-0"
                >
                  <X className="mt-0.5 size-4 text-danger" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium leading-[1.4]">{x.t}</div>
                    <div className="mt-[3px] text-xs leading-[1.5] text-tx-3">{x.d}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-b border-border bg-layer px-6 py-5">
            <div className="border-l-[3px] border-danger bg-danger-bg p-3.5 text-[13px] leading-[1.55] text-danger-tx">
              <b className="font-semibold">
                {stats.year} queda cerrado y en solo lectura.
              </b>{" "}
              Las {stats.areaCount} áreas dejarán de poder reportar sobre ese año; los{" "}
              {stats.missing} indicadores sin dato quedan así de forma permanente. Esta acción no se
              puede deshacer desde la interfaz.
            </div>
          </div>
        </>
      ) : null}

      {error ? (
        <div role="alert" className="border-l-2 border-danger bg-danger-bg p-3.5 text-sm text-danger-tx">
          {error}
        </div>
      ) : null}

      {/* ---------------------------- acciones ---------------------------- */}
      <div className="flex flex-wrap justify-end gap-2.5 border-t border-border bg-layer-2 px-6 py-4">
        {paso > 1 ? (
          <button
            type="button"
            onClick={() => setPaso(paso - 1)}
            className="h-9 border-b border-border-strong bg-layer-2 px-3 text-[13px] hover:bg-layer-hover"
          >
            Atrás
          </button>
        ) : null}

        {paso < 3 ? (
          <button
            type="button"
            onClick={() => setPaso(paso + 1)}
            className="h-9 bg-azul px-3.5 text-[13px] font-semibold text-white hover:bg-azul-claro"
          >
            {paso === 1 ? "Continuar" : "Ver resumen"}
          </button>
        ) : (
          <button
            type="button"
            disabled={pending || preview.total === 0}
            onClick={ejecutar}
            className="inline-flex h-9 items-center gap-2 bg-danger px-3.5 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="size-4" aria-hidden="true" />
            )}
            Cerrar {stats.year} y abrir {toYear}
          </button>
        )}
      </div>
    </>
  );
}
