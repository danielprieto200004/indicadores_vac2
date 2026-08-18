import { Paperclip, Link2, CircleDashed } from "lucide-react";

import { Cell, StatusTag } from "@/components/ui/bits";
import { colorForPercent } from "@/lib/status-ui";
import type { Report } from "@/server/domain";
import { formatNumber } from "@/lib/utils";

/**
 * La bitácora del indicador.
 *
 * Cada trimestre es una entrada y todas quedan a la vista. No va detrás de una
 * pestaña ni de un «ver más»: el valor de la observación anterior está en
 * poder leerla mientras se escribe la siguiente.
 */
export function ReportHistory({ reports }: { reports: Report[] }) {
  if (reports.length === 0) {
    return (
      <Cell className="flex items-center gap-3 py-8 text-sm text-tx-2">
        <CircleDashed className="size-5 shrink-0" aria-hidden="true" />
        Este indicador todavía no tiene reportes. El primero que registres abrirá el historial.
      </Cell>
    );
  }

  return (
    <ol className="bg-layer">
      {reports.map((r, idx) => (
        <li key={r.id} className="relative flex gap-4 px-4 py-4 first:pt-5">
          {/* Línea de tiempo: una regla vertical, no adornos. */}
          <div className="relative flex w-16 shrink-0 flex-col items-start">
            <span
              className="mt-1 h-2.5 w-2.5 rounded-full"
              style={{ background: colorForPercent(r.percent) }}
              aria-hidden="true"
            />
            {idx < reports.length - 1 ? (
              <span
                className="absolute left-[4.5px] top-5 h-[calc(100%+1rem)] w-px bg-border"
                aria-hidden="true"
              />
            ) : null}
            <span className="mt-1.5 text-xs font-medium tabular-nums">
              {r.period?.label ?? "—"}
            </span>
          </div>

          <div className="min-w-0 flex-1 border-t border-border pt-0.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-lg tabular-nums leading-none">{Math.round(r.percent)}%</span>
              <StatusTag status={r.status} />
              {r.value !== null ? (
                <span className="text-xs text-tx-3">Valor: {formatNumber(r.value)}</span>
              ) : null}
            </div>

            {r.comment ? (
              <p className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-tx-2">
                {r.comment}
              </p>
            ) : (
              <p className="mt-2 text-sm italic text-tx-3">Sin observación.</p>
            )}

            {r.evidence.length ? (
              <ul className="mt-2.5 flex flex-wrap gap-2">
                {r.evidence.map((e, i) =>
                  e.kind === "file" ? (
                    <li key={i}>
                      <a
                        href={`/evidencia/${e.path}`}
                        className="inline-flex items-center gap-1.5 border border-border-strong px-2 py-1 text-xs hover:bg-layer-hover"
                      >
                        <Paperclip className="size-3" aria-hidden="true" />
                        <span className="max-w-[220px] truncate">{e.name}</span>
                      </a>
                    </li>
                  ) : (
                    <li key={i}>
                      <a
                        href={e.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1.5 border border-border-strong px-2 py-1 text-xs hover:bg-layer-hover"
                      >
                        <Link2 className="size-3" aria-hidden="true" />
                        <span className="max-w-[220px] truncate">{e.label}</span>
                      </a>
                    </li>
                  ),
                )}
              </ul>
            ) : (
              <div className="mt-2.5 text-xs text-tx-3">Sin evidencia adjunta.</div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
