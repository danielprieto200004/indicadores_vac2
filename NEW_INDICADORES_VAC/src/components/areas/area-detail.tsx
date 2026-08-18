import { Paperclip, Link2 } from "lucide-react";

import type { AreaDetail } from "@/server/repositories/areas";
import { colorForPercent, textColorForPercent } from "@/lib/status-ui";
import { formatDate, formatNumber } from "@/lib/utils";
import type { Report } from "@/server/domain";

/**
 * Detalle de un área.
 *
 * Cada indicador trae su bitácora completa desplegada, no detrás de un
 * «ver historial»: el valor de una observación anterior está en poder
 * leerla junto a la siguiente para ver si el área avanzó o repitió el
 * mismo texto.
 */

function LineaTiempo({ history }: { history: Report[] }) {
  if (history.length === 0) {
    return (
      <div className="mt-3 border-l-2 border-border pl-3.5">
        <div className="text-[13px] italic text-tx-3">
          Todavía no ha reportado nada.
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-col gap-3.5 border-l-2 border-border pl-3.5">
      {history.map((r, k) => {
        const anterior = history[k + 1];
        // La diferencia contra la entrega anterior es lo que convierte una
        // lista de porcentajes en una lectura de evolución.
        const delta = anterior
          ? Math.round(r.percent) - Math.round(anterior.percent)
          : null;

        return (
          <div key={r.id} className="relative">
            <span
              aria-hidden="true"
              className="absolute -left-[19px] top-[5px] size-[9px] rounded-full outline outline-2 outline-layer"
              style={{
                background: k === 0 ? "var(--azul)" : "var(--border-strong)",
              }}
            />
            <div className="flex flex-wrap items-baseline gap-x-2.5">
              <span className="text-xs font-semibold tabular-nums">
                {r.period?.label ?? "—"}
              </span>
              <span className="text-[11.5px] text-tx-3">
                {formatDate(r.date)}
              </span>
              {k === 0 ? (
                <span className="bg-azul-wash px-1.5 py-[2px] text-[10.5px] font-semibold uppercase tracking-[.32px] text-azul">
                  último
                </span>
              ) : null}
              <span
                className="ml-auto text-[12.5px] tabular-nums"
                style={{ color: textColorForPercent(r.percent) }}
              >
                {Math.round(r.percent)}%
                {delta !== null ? (
                  <span
                    className="ml-1"
                    style={{
                      color: delta >= 0 ? "var(--ok-tx)" : "var(--danger-tx)",
                    }}
                  >
                    {delta >= 0 ? "+" : ""}
                    {delta}
                  </span>
                ) : null}
              </span>
            </div>

            <div
              className={`mt-1 text-[13px] leading-[1.55] ${
                r.comment ? "text-tx" : "italic text-tx-3"
              }`}
            >
              {r.comment ?? "Sin comentario en esta entrega"}
            </div>

            {r.evidence.length > 0 ? (
              <div className="mt-[7px] flex flex-wrap items-center gap-2">
                {r.evidence.map((e, i) =>
                  e.kind === "file" ? (
                    <a
                      key={i}
                      href={`/evidencia/${e.path}`}
                      className="inline-flex max-w-[320px] items-center gap-1.5 border-b border-border-strong bg-layer-2 p-[5px_10px] text-xs hover:bg-layer-hover"
                    >
                      <Paperclip
                        className="size-3 shrink-0 text-tx-3"
                        aria-hidden="true"
                      />
                      <span className="truncate">{e.name}</span>
                    </a>
                  ) : (
                    <a
                      key={i}
                      href={e.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex max-w-[320px] items-center gap-1.5 border-b border-border-strong bg-layer-2 p-[5px_10px] text-xs hover:bg-layer-hover"
                    >
                      <Link2
                        className="size-3 shrink-0 text-tx-3"
                        aria-hidden="true"
                      />
                      <span className="truncate">{e.label}</span>
                    </a>
                  ),
                )}
              </div>
            ) : (
              <div className="mt-[7px] text-xs text-warn-tx">Sin evidencia</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function AreaDetailView({
  detail,
  hideHeader = false,
}: {
  detail: AreaDetail;
  /**
   * Cuando el usuario tiene una sola área, el título de la página ya dice su
   * nombre. Repetirlo aquí sería el mismo texto dos veces seguidas.
   */
  hideHeader?: boolean;
}) {
  const { summary: s, indicators, objectives } = detail;
  const tipoTxt =
    s.type === "escuela"
      ? "Escuela"
      : s.type === "direccion"
        ? "Dirección"
        : "Otra dependencia";

  return (
    // Con lista maestra al lado, el detalle tiene su propio scroll para que
    // las dos columnas se muevan por separado. Sin ella, fluye con la página.
    <div
      className={hideHeader ? "bg-bg" : "max-h-[78vh] overflow-y-auto bg-bg"}
    >
      {hideHeader ? null : (
        <div className="border-b border-border bg-layer px-6 pb-4 pt-5">
          <span className="inline-block bg-azul-wash px-[9px] py-[3px] text-[11px] font-semibold uppercase tracking-[.32px] text-azul">
            {tipoTxt}
          </span>
          <h2 className="mt-2 text-[24px] font-normal leading-[1.25]">
            {s.name}
          </h2>
        </div>
      )}

      <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
        {[
          {
            k: "Avance",
            v: s.averagePercent === null ? "—" : `${s.averagePercent}%`,
            c: textColorForPercent(s.averagePercent),
          },
          { k: "Indicadores", v: String(s.total) },
          {
            k: "Sin reportar",
            v: String(s.missing),
            c: s.missing ? "var(--warn-tx)" : undefined,
          },
          {
            k: "Evidencias",
            v: String(s.evidenceCount),
            c: s.evidenceCount ? undefined : "var(--warn-tx)",
          },
        ].map((x) => (
          <div key={x.k} className="bg-layer p-[14px_16px]">
            <div className="text-[11.5px] text-tx-2">{x.k}</div>
            <div
              className="mt-1 text-[28px] font-light leading-[1.1] tabular-nums"
              style={{ color: x.c }}
            >
              {x.v}
            </div>
          </div>
        ))}
      </div>

      {/*
        Los objetivos a los que NO aporta también se muestran, tachados. El
        vacío es información: saber a qué no aporta un área es justamente lo
        que revela un hueco del plan.
      */}
      <div className="border-t border-border bg-layer px-6 py-3.5">
        <span className="text-xs tracking-[.32px] text-tx-2">
          Objetivos macro a los que aporta
        </span>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {objectives.map((o) => {
            const aporta = s.objectiveIndexes.includes(o.index);
            return (
              <span
                key={o.index}
                title={o.title}
                className={
                  aporta
                    ? "bg-azul-wash p-[5px_10px] text-xs font-medium text-azul"
                    : "bg-layer-2 p-[5px_10px] text-xs text-tx-3 line-through decoration-border-strong"
                }
              >
                {o.shortName}
              </span>
            );
          })}
        </div>
        {s.objectiveIndexes.length === 0 ? (
          <p className="mt-2.5 text-xs text-danger-tx">
            <b className="font-semibold">
              Esta área no aporta a ningún objetivo macro.
            </b>{" "}
            Todos sus indicadores son propios.
          </p>
        ) : null}
      </div>

      {/*
        La lista de indicadores tiene su propio scroll.
        Cada uno despliega su bitácora completa, así que seis indicadores con
        cuatro entregas cada uno hacen una página larguísima donde las cifras
        del área y los objetivos a los que aporta quedan fuera de vista justo
        cuando sirven de referencia para leer el detalle.
      */}
      <div
        className={
          hideHeader
            ? "max-h-[calc(100vh-340px)] min-h-[320px] overflow-y-auto border-t border-border"
            : "max-h-[calc(78vh-260px)] min-h-[280px] overflow-y-auto border-t border-border"
        }
      >
        {indicators.map((i) => (
          <article
            key={`${i.source}-${i.id}`}
            className="border-t border-border bg-layer px-6 py-4 first:border-t-0"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[14.5px] font-semibold leading-[1.35]">
                  {i.name}
                </div>
                <div className="mt-[3px] text-xs text-tx-3">
                  {i.objectiveIndex === null ? (
                    "Indicador propio del área"
                  ) : (
                    <span title={i.objectiveTitle ?? undefined}>
                      {i.objectiveShort}
                    </span>
                  )}
                  {i.lastPeriodLabel
                    ? ` · reportado en ${i.lastPeriodLabel}`
                    : " · sin reporte este año"}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div
                  className="text-[20px] tabular-nums"
                  style={{ color: textColorForPercent(i.percent) }}
                >
                  {i.percent === null ? "—" : `${i.percent}%`}
                </div>
                <div className="mt-[2px] text-xs tabular-nums text-tx-2">
                  {i.target === null
                    ? "sin meta"
                    : i.value === null
                      ? `meta ${formatNumber(i.target)}`
                      : `${formatNumber(i.value)} de ${formatNumber(i.target)}`}
                </div>
              </div>
            </div>

            <div className="mt-2.5 h-1.5 bg-border">
              <div
                className="h-full"
                style={{
                  width: `${i.percent ?? 0}%`,
                  background: colorForPercent(i.percent),
                }}
              />
            </div>

            <LineaTiempo history={i.history} />
          </article>
        ))}
      </div>

      <div className="bg-layer px-6 py-2.5 text-xs text-tx-3">
        {indicators.length}{" "}
        {indicators.length === 1 ? "indicador" : "indicadores"} · cada entrega
        muestra su diferencia contra la anterior
      </div>
    </div>
  );
}
