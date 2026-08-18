import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";

import { requireMember, canAccessArea } from "@/server/auth/guards";
import { getIndicator, getIndicatorHistory } from "@/server/repositories/indicators";
import { getOpenPeriod, daysUntilClose } from "@/server/repositories/periods";
import { getReportForPeriod } from "@/server/repositories/reports";
import { Cell, Grid, SectionBar, StatusTag } from "@/components/ui/bits";
import { ReportForm } from "@/components/indicadores/report-form";
import { ReportHistory } from "@/components/indicadores/report-history";
import { formatNumber } from "@/lib/utils";

type Params = { source: string; id: string };

export default async function IndicadorPage({ params }: { params: Promise<Params> }) {
  const { source: rawSource, id } = await params;
  if (rawSource !== "contribution" && rawSource !== "own") notFound();
  const source = rawSource;

  const profile = await requireMember();
  const indicator = await getIndicator(id, source);
  if (!indicator) notFound();

  // Un indicador de otra área no se muestra: ni siquiera su nombre.
  if (!indicator.area || !canAccessArea(profile, indicator.area.id)) notFound();

  const [period, history] = await Promise.all([
    getOpenPeriod(),
    getIndicatorHistory(id, source),
  ]);

  const reporteDelPeriodo = period ? await getReportForPeriod(id, source, period.id) : null;
  const dias = period ? daysUntilClose(period) : null;
  const enRevision = indicator.estado !== "activo";
  const ultimo = history[0] ?? null;

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <Link
          href="/indicadores"
          className="inline-flex items-center gap-1.5 text-xs text-azul-claro hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Gestión de indicadores
        </Link>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusTag status={ultimo?.status ?? null} />
          {enRevision ? (
            <span className="inline-flex h-6 items-center rounded-xl bg-warn-bg px-2.5 text-xs text-warn-tx">
              {indicator.estado === "propuesto" ? "En revisión" : "Devuelto para ajustes"}
            </span>
          ) : null}
        </div>

        <h1 className="mt-2 max-w-3xl text-[22px] font-normal leading-snug">{indicator.name}</h1>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-tx-3">
          <span>{indicator.area.name}</span>
          <span>
            {indicator.objectiveTitle
              ? `Aporta a: ${indicator.objectiveTitle}`
              : "Indicador propio del área"}
          </span>
          <span>Año {indicator.year}</span>
        </div>
      </div>

      {indicator.description ? (
        <Cell className="border-t border-border text-sm leading-relaxed text-tx-2">
          {indicator.description}
        </Cell>
      ) : null}

      <Grid className="grid-cols-2 md:grid-cols-4">
        <Cell>
          <div className="text-xs text-tx-3">Meta</div>
          <div className="mt-1 text-xl tabular-nums">
            {indicator.target !== null ? formatNumber(indicator.target) : "—"}
          </div>
          {indicator.targetDescription ? (
            <div className="mt-1 text-xs leading-snug text-tx-3">{indicator.targetDescription}</div>
          ) : (
            <div className="mt-1 text-xs text-tx-3">Sin meta numérica: el avance se reporta a mano</div>
          )}
        </Cell>
        <Cell>
          <div className="text-xs text-tx-3">Último avance</div>
          <div className="mt-1 text-xl tabular-nums">
            {ultimo ? `${Math.round(ultimo.percent)}%` : "—"}
          </div>
          <div className="mt-1 text-xs text-tx-3">
            {ultimo?.period?.label ?? "Sin reportes todavía"}
          </div>
        </Cell>
        <Cell>
          <div className="text-xs text-tx-3">Valor alcanzado</div>
          <div className="mt-1 text-xl tabular-nums">
            {ultimo?.value !== null && ultimo?.value !== undefined ? formatNumber(ultimo.value) : "—"}
          </div>
        </Cell>
        <Cell>
          <div className="text-xs text-tx-3">Entregas registradas</div>
          <div className="mt-1 text-xl tabular-nums">{history.length}</div>
        </Cell>
      </Grid>

      {/* ---------------------------- Reportar ---------------------------- */}

      <SectionBar
        title={reporteDelPeriodo ? "Actualizar el reporte del trimestre" : "Registrar avance"}
        hint={
          period
            ? dias !== null && dias >= 0
              ? `${period.label} · cierra en ${dias} ${dias === 1 ? "día" : "días"}`
              : period.label
            : undefined
        }
      />

      {enRevision ? (
        <Cell className="flex items-start gap-3 text-sm text-tx-2">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            Este indicador todavía está en revisión. No se puede reportar avance hasta que un
            administrador lo apruebe, porque su avance movería la cifra del objetivo macro.
          </div>
        </Cell>
      ) : !period ? (
        <Cell className="flex items-start gap-3 text-sm text-tx-2">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            No hay ningún trimestre abierto. Un administrador debe abrirlo antes de que se pueda
            registrar avance.
          </div>
        </Cell>
      ) : (
        <ReportForm
          indicatorId={indicator.id}
          source={source}
          areaId={indicator.area.id}
          periodId={period.id}
          periodLabel={period.label}
          target={indicator.target}
          targetDescription={indicator.targetDescription}
          existing={
            reporteDelPeriodo
              ? {
                  currentValue: reporteDelPeriodo.current_value as number | null,
                  percent: reporteDelPeriodo.percent as number,
                }
              : null
          }
        />
      )}

      {/* ---------------------------- Bitácora ---------------------------- */}

      <SectionBar
        title="Historial de entregas"
        hint={history.length ? `${history.length} registradas` : undefined}
      />
      <ReportHistory reports={history} />
    </>
  );
}
