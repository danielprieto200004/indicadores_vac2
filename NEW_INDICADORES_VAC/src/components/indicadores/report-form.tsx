"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Paperclip, Link2, X, CircleCheck } from "lucide-react";

import { createSupabaseBrowserClient } from "@/server/supabase/client";
import { guardarReporte } from "@/app/(app)/indicadores/actions";
import {
  extraerEvidencia,
  type ResultadoExtraccion,
} from "@/app/(app)/indicadores/evidencia-actions";
import { computePercent, trafficLightFromPercent } from "@/lib/status";
import { colorForPercent } from "@/lib/status-ui";
import { StatusTag, Bar } from "@/components/ui/bits";
import { formatNumber } from "@/lib/utils";

/** Quita acentos y caracteres que rompen una ruta de almacenamiento. */
function nombreSeguro(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(-120) || "archivo"
  );
}

/**
 * Formulario de reporte trimestral.
 *
 * La observación arranca SIEMPRE EN BLANCO, incluso cuando ya existe un
 * reporte del trimestre. Es deliberado: cada entrega es una anotación nueva
 * de la bitácora, no una corrección de la anterior. Prellenarla llevaría a
 * sobrescribir sin querer lo que se escribió antes — fue exactamente el error
 * que el usuario tuvo que corregirme.
 *
 * El valor numérico sí se prellena, porque ahí lo que se reporta es un
 * acumulado y volver a escribirlo desde cero sería trabajo perdido.
 */
export function ReportForm({
  indicatorId,
  source,
  areaId,
  periodId,
  periodLabel,
  target,
  targetDescription,
  existing,
  onSaved,
}: {
  indicatorId: string;
  source: "contribution" | "own";
  areaId: string;
  periodId: string;
  periodLabel: string;
  target: number | null;
  targetDescription: string | null;
  existing: { currentValue: number | null; percent: number } | null;
  /** Se llama tras guardar. El panel lo usa para cerrarse solo. */
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const tieneMeta = target !== null && target > 0;

  const [valor, setValor] = useState(existing?.currentValue?.toString() ?? "");
  const [porcentajeManual, setPorcentajeManual] = useState(
    tieneMeta ? "" : (existing?.percent?.toString() ?? ""),
  );
  const [observacion, setObservacion] = useState("");
  const [archivos, setArchivos] = useState<File[]>([]);
  const [enlaces, setEnlaces] = useState<string[]>([]);
  const [enlaceNuevo, setEnlaceNuevo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  // Archivos que se subieron pero de los que no se pudo leer el texto. No
  // es un fallo del reporte —el archivo quedó guardado— pero quien sube
  // debe saberlo para poder mandar un original legible si le importa.
  const [ilegibles, setIlegibles] = useState<ResultadoExtraccion[]>([]);

  // El avance se calcula en vivo con la MISMA función que usa el servidor,
  // para que lo que se ve antes de guardar sea lo que queda guardado.
  const avance = useMemo(
    () =>
      computePercent({
        meta: target,
        currentValue: valor === "" ? null : Number(valor),
        manualPercent: porcentajeManual === "" ? null : Number(porcentajeManual),
      }),
    [target, valor, porcentajeManual],
  );

  const semaforo = trafficLightFromPercent(avance);

  function agregarEnlace() {
    const url = enlaceNuevo.trim();
    if (!url) return;
    try {
      new URL(url);
    } catch {
      setError("El enlace no es una dirección válida. Debe empezar por https://");
      return;
    }
    setEnlaces((prev) => [...prev, url]);
    setEnlaceNuevo("");
    setError(null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!observacion.trim()) {
      setError("Escribe qué se hizo este trimestre. Es lo que da contexto a la cifra.");
      return;
    }

    let rutas: string[] = [];
    const nombres: string[] = [];

    if (archivos.length) {
      setSubiendo(true);
      try {
        const supabase = createSupabaseBrowserClient();
        // Carpeta por área e indicador: así una evidencia nunca pisa la de otro.
        const carpeta = `${areaId}/${indicatorId}/${periodId}`;
        for (const file of archivos) {
          const ruta = `${carpeta}/${Date.now()}-${nombreSeguro(file.name)}`;
          const { error: upErr } = await supabase.storage
            .from("evidence")
            .upload(ruta, file, { upsert: true });
          if (upErr) throw new Error(upErr.message);
          rutas.push(ruta);
          nombres.push(file.name);
        }
      } catch (err) {
        setSubiendo(false);
        setError(
          `No se pudo subir la evidencia: ${err instanceof Error ? err.message : "error desconocido"}`,
        );
        return;
      }
      setSubiendo(false);
    }

    startTransition(async () => {
      // La conversión a texto va DESPUÉS de subir y ANTES de guardar el
      // reporte, pero nunca lo bloquea: si falla, el archivo ya está a salvo
      // y el reporte se guarda igual. Solo se avisa.
      if (rutas.length) {
        const resultados = await Promise.all(
          rutas.map((r, i) => extraerEvidencia(r, nombres[i] ?? "archivo").catch(() => null)),
        );
        setIlegibles(
          resultados.filter(
            (r): r is ResultadoExtraccion => r !== null && r.estado !== "listo",
          ),
        );
      }

      const res = await guardarReporte({
        indicatorId,
        source,
        periodId,
        currentValue: valor === "" ? null : Number(valor),
        manualPercent: porcentajeManual === "" ? null : Number(porcentajeManual),
        comment: observacion,
        evidencePaths: rutas,
        evidenceLinks: enlaces,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setObservacion("");
      setArchivos([]);
      setEnlaces([]);
      router.refresh();
      onSaved?.();
    });
  }

  const ocupado = pending || subiendo;

  return (
    <form onSubmit={onSubmit} className="bg-layer p-4">
      {existing ? (
        <div className="mb-4 flex items-start gap-2 border-l-2 border-azul bg-azul-wash p-3 text-[13px] text-azul">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            Ya reportaste <b className="font-semibold">{periodLabel}</b>. Guardar de nuevo{" "}
            <b className="font-semibold">actualiza</b> ese reporte — no crea uno duplicado. Los
            trimestres anteriores no se tocan.
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {/* --------------------------- La cifra --------------------------- */}
        <div>
          {tieneMeta ? (
            <>
              <label htmlFor="valor" className="block text-sm font-medium">
                ¿Cuánto llevas?
              </label>
              <p className="mt-0.5 text-xs text-tx-3">
                La meta es {formatNumber(target)}
                {targetDescription ? ` — ${targetDescription}` : ""}. El avance se calcula solo.
              </p>
              <input
                id="valor"
                type="number"
                min={0}
                step="any"
                inputMode="decimal"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className="mt-2 h-10 w-full border-0 border-b border-border-strong bg-layer-2 px-3 text-sm tabular-nums focus:border-azul focus:outline-none"
                placeholder="0"
              />
            </>
          ) : (
            <>
              <label htmlFor="pct" className="block text-sm font-medium">
                ¿Qué porcentaje de avance llevas?
              </label>
              <p className="mt-0.5 text-xs text-tx-3">
                Este indicador no tiene meta numérica, así que el avance lo estimas tú.
              </p>
              <input
                id="pct"
                type="number"
                min={0}
                max={100}
                step="any"
                inputMode="decimal"
                value={porcentajeManual}
                onChange={(e) => setPorcentajeManual(e.target.value)}
                className="mt-2 h-10 w-full border-0 border-b border-border-strong bg-layer-2 px-3 text-sm tabular-nums focus:border-azul focus:outline-none"
                placeholder="0"
              />
            </>
          )}
        </div>

        {/* ------------------- Vista previa del resultado ------------------ */}
        <div className="bg-layer-2 p-3">
          <div className="text-xs text-tx-3">Quedará registrado como</div>
          <div className="mt-1.5 flex items-baseline gap-2.5">
            <span className="text-3xl font-normal tabular-nums leading-none">
              {Math.round(avance)}%
            </span>
            <StatusTag status={semaforo} />
          </div>
          <Bar percent={avance} color={colorForPercent(avance)} className="mt-3" />
        </div>
      </div>

      {/* ------------------------- La observación ------------------------- */}
      <div className="mt-5">
        <label htmlFor="obs" className="block text-sm font-medium">
          ¿Qué se hizo este trimestre?
        </label>
        <p className="mt-0.5 text-xs text-tx-3">
          Se agrega al historial como una entrada nueva. Las observaciones anteriores se conservan.
        </p>
        <textarea
          id="obs"
          rows={4}
          value={observacion}
          onChange={(e) => setObservacion(e.target.value)}
          className="mt-2 w-full resize-y border-0 border-b border-border-strong bg-layer-2 p-3 text-sm leading-relaxed focus:border-azul focus:outline-none"
          placeholder="Ej.: Se firmaron 12 convenios nuevos con universidades de México y Chile; quedan 3 en revisión jurídica."
        />
      </div>

      {/* --------------------------- Evidencia --------------------------- */}
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-medium">
            <Paperclip className="size-4" aria-hidden="true" />
            Adjuntar archivos
          </div>
          <p className="mt-0.5 text-xs text-tx-3">
            Preferible al enlace: el archivo queda guardado aquí y no desaparece si alguien se va de
            la institución.
          </p>
          <input
            type="file"
            multiple
            onChange={(e) => setArchivos(Array.from(e.target.files ?? []))}
            className="mt-2 block w-full text-xs file:mr-3 file:border-0 file:bg-azul file:px-3 file:py-2 file:text-xs file:text-white hover:file:bg-azul-claro"
          />
          {archivos.length ? (
            <ul className="mt-2 space-y-1">
              {archivos.map((f, idx) => (
                <li key={idx} className="flex items-center gap-2 text-xs text-tx-2">
                  <Paperclip className="size-3 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <button
                    type="button"
                    onClick={() => setArchivos((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-tx-3 hover:text-danger"
                    aria-label={`Quitar ${f.name}`}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-sm font-medium">
            <Link2 className="size-4" aria-hidden="true" />
            O pegar un enlace
          </div>
          <p className="mt-0.5 text-xs text-tx-3">
            Si está en SharePoint, verifica que sea un enlace institucional y no de tu OneDrive
            personal.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              type="url"
              value={enlaceNuevo}
              onChange={(e) => setEnlaceNuevo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  agregarEnlace();
                }
              }}
              placeholder="https://…"
              className="h-9 min-w-0 flex-1 border-0 border-b border-border-strong bg-layer-2 px-3 text-sm focus:border-azul focus:outline-none"
            />
            <button
              type="button"
              onClick={agregarEnlace}
              className="h-9 shrink-0 border border-border-strong px-3 text-xs hover:bg-layer-hover"
            >
              Agregar
            </button>
          </div>
          {enlaces.length ? (
            <ul className="mt-2 space-y-1">
              {enlaces.map((u, idx) => (
                <li key={idx} className="flex items-center gap-2 text-xs text-tx-2">
                  <Link2 className="size-3 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{u}</span>
                  <button
                    type="button"
                    onClick={() => setEnlaces((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-tx-3 hover:text-danger"
                    aria-label="Quitar enlace"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      {error ? (
        <div role="alert" className="mt-4 border-l-2 border-danger bg-danger-bg p-3 text-sm text-danger-tx">
          {error}
        </div>
      ) : null}

      {/*
        Naranja y no rojo: el archivo SÍ quedó guardado y el reporte también.
        Lo único que no se pudo es leer su texto. Marcarlo como error haría
        creer que hay que volver a subirlo.
      */}
      {ilegibles.length > 0 ? (
        <div className="mt-4 border-l-2 border-warn bg-warn-bg p-3 text-sm text-warn-tx">
          <div className="font-semibold">
            {ilegibles.length === 1
              ? "Un archivo quedó guardado, pero no se pudo leer su texto"
              : `${ilegibles.length} archivos quedaron guardados, pero no se pudo leer su texto`}
          </div>
          <ul className="mt-2 space-y-1.5">
            {ilegibles.map((x) => (
              <li key={x.ruta}>
                <b className="font-medium">{x.nombre}</b> — {x.motivo}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-5 flex items-center gap-3">
        <button
          type="submit"
          disabled={ocupado}
          className="inline-flex h-10 items-center gap-2 bg-azul px-5 text-sm text-white hover:bg-azul-claro disabled:opacity-50"
        >
          {ocupado ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {subiendo ? "Subiendo evidencia…" : pending ? "Guardando…" : existing ? "Actualizar reporte" : "Guardar reporte"}
        </button>
        <span className="text-xs text-tx-3">{periodLabel}</span>
      </div>
    </form>
  );
}
