import Link from "next/link";
import { ChevronRight, Paperclip } from "lucide-react";

import { Bar, StatusTag } from "@/components/ui/bits";
import { colorForPercent } from "@/lib/status-ui";
import type { TrafficLight } from "@/lib/status";
import { formatNumber } from "@/lib/utils";

export type RowIndicator = {
  id: string;
  source: "contribution" | "own";
  name: string;
  areaName: string | null;
  objectiveTitle: string | null;
  target: number | null;
  targetDescription: string | null;
  percent: number | null;
  status: TrafficLight | null;
  lastPeriodLabel: string | null;
  evidenceCount: number;
};

/**
 * Una fila del listado.
 *
 * Toda la fila es un enlace: el objetivo de esta pantalla es reportar, así que
 * no tiene sentido esconder la acción en un botón pequeño al final.
 */
export function IndicatorRow({
  indicator: i,
  reportado,
  periodoAbierto,
}: {
  indicator: RowIndicator;
  reportado: boolean;
  periodoAbierto: boolean;
}) {
  return (
    <Link
      href={`/indicadores/${i.source}/${i.id}`}
      className="group flex items-start gap-4 bg-layer p-4 transition-colors hover:bg-layer-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-azul"
    >
      {/* Marca de pendiente: una franja, no un punto de color suelto. */}
      <span
        aria-hidden="true"
        className={`mt-0.5 w-1 self-stretch ${reportado ? "bg-transparent" : "bg-amarillo"}`}
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {!reportado && periodoAbierto ? (
            <span className="inline-flex h-5 items-center rounded-xl bg-amarillo-wash px-2 text-[11px] font-medium tracking-[.32px] text-azul">
              Falta reportar
            </span>
          ) : null}
          <StatusTag status={i.status} />
          {i.evidenceCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-tx-3">
              <Paperclip className="size-3" aria-hidden="true" />
              {i.evidenceCount}
            </span>
          ) : null}
        </div>

        <div className="mt-1.5 text-sm font-medium leading-snug">{i.name}</div>

        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-tx-3">
          {i.areaName ? <span>{i.areaName}</span> : null}
          <span className="text-tx-3">
            {i.objectiveTitle ? (
              <span title={i.objectiveTitle}>
                Aporta a objetivo macro
              </span>
            ) : (
              "Indicador propio"
            )}
          </span>
          {i.target !== null ? (
            <span>
              Meta {formatNumber(i.target)}
              {i.targetDescription ? ` ${i.targetDescription}` : ""}
            </span>
          ) : (
            <span>Sin meta numérica</span>
          )}
          {i.lastPeriodLabel ? <span>Último reporte {i.lastPeriodLabel}</span> : null}
        </div>
      </div>

      <div className="flex w-32 shrink-0 flex-col items-end gap-1.5 pt-0.5">
        <div className="text-lg font-normal tabular-nums leading-none">
          {i.percent === null ? <span className="text-tx-3">—</span> : `${Math.round(i.percent)}%`}
        </div>
        <Bar percent={i.percent} color={colorForPercent(i.percent)} className="w-full" height="h-1.5" />
      </div>

      <ChevronRight
        className="mt-1 size-4 shrink-0 text-tx-3 transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}
