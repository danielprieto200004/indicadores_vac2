import { requireMember } from "@/server/auth/guards";
import { getTablero } from "@/server/repositories/tablero";
import { getOpenPeriod } from "@/server/repositories/periods";
import { Filters } from "@/components/tablero/filters";
import { PrintButton } from "@/components/reportes/print-button";
import { TrendChart, StatusBar, RankingBars } from "@/components/reportes/charts";
import { Cell, Grid, SectionBar, StatusTag } from "@/components/ui/bits";
import { STATUS_ORDER } from "@/lib/status-ui";
import { formatNumber } from "@/lib/utils";

export const metadata = { title: "Reporte" };

export default async function ReportesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireMember();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

  const [t, periodoAbierto] = await Promise.all([
    getTablero(profile, { areaId: one(sp.area), objectiveId: one(sp.objetivo) }),
    getOpenPeriod(),
  ]);

  const { totals } = t;
  const generado = new Date().toLocaleString("es-CO", {
    dateStyle: "long",
    timeStyle: "short",
  });

  const alcance =
    t.scope.areaName ?? t.scope.objectiveName ?? "Rectoría Bogotá — todas las áreas";

  const buckets = [
    { key: "verde" as const, n: totals.ok },
    { key: "naranja" as const, n: totals.warn },
    { key: "rojo" as const, n: totals.danger },
    { key: "sin_dato" as const, n: totals.missing },
  ];

  // Peor primero: un reporte ejecutivo se lee por lo que necesita decisión.
  const ranking = [...t.areas]
    .sort((a, b) => (a.averagePercent ?? -1) - (b.averagePercent ?? -1))
    .map((a) => ({
      label: a.name,
      value: a.averagePercent,
      detail: `${a.reported}/${a.indicators} reportados`,
    }));

  const sinReportar = t.indicators.filter((i) => !i.latest);

  return (
    <>
      {/* --------------------------- Encabezado --------------------------- */}
      <div className="flex flex-wrap items-end justify-between gap-4 bg-layer px-6 pb-4 pt-5">
        <div>
          <div className="text-xs text-tx-2">
            Vicerrectoría Académica · Rectoría Bogotá · Plan de desarrollo {t.period.year}
          </div>
          <h1 className="mt-1.5 text-[28px] font-normal leading-tight">
            Reporte de seguimiento
          </h1>
          <div className="mt-1 text-sm text-tx-2">{alcance}</div>
        </div>
        <PrintButton />
      </div>

      <div className="no-print">
        <Filters
          areas={t.areas.map((a) => ({ id: a.id, name: a.name }))}
          objectives={t.objectives.map((o) => ({ id: o.id, shortName: o.shortName }))}
        />
      </div>

      {/* Solo aparece en el PDF: quien lo recibe por correo no ve la pantalla. */}
      <div className="hidden px-6 py-2 text-xs text-tx-3 print:block">
        Generado el {generado}
        {periodoAbierto ? ` · trimestre abierto: ${periodoAbierto.label}` : ""}
      </div>

      {/* ---------------------------- Resumen ----------------------------- */}
      <SectionBar title="Panorama" hint={`${totals.total} indicadores`} />

      <Grid className="grid-cols-2 md:grid-cols-4">
        <Cell>
          <div className="text-xs text-tx-3">Avance promedio</div>
          <div className="mt-1 text-[32px] font-normal leading-none tabular-nums">
            {totals.averagePercent === null ? "—" : `${totals.averagePercent}%`}
          </div>
          <div className="mt-1.5 text-xs text-tx-3">
            Sobre los {totals.reported} indicadores con reporte
          </div>
        </Cell>
        <Cell>
          <div className="text-xs text-tx-3">Indicadores</div>
          <div className="mt-1 text-[32px] font-normal leading-none tabular-nums">
            {totals.total}
          </div>
          <div className="mt-1.5 text-xs text-tx-3">{t.areas.length} áreas</div>
        </Cell>
        <Cell>
          <div className="text-xs text-tx-3">Con reporte</div>
          <div className="mt-1 text-[32px] font-normal leading-none tabular-nums">
            {totals.reported}
          </div>
          <div className="mt-1.5 text-xs text-tx-3">
            {totals.total > 0 ? `${Math.round((totals.reported / totals.total) * 100)}% de cobertura` : "—"}
          </div>
        </Cell>
        <Cell>
          <div className="text-xs text-tx-3">Requieren atención</div>
          <div className="mt-1 text-[32px] font-normal leading-none tabular-nums">
            {totals.danger + totals.missing}
          </div>
          <div className="mt-1.5 text-xs text-tx-3">
            {totals.danger} en rojo · {totals.missing} sin reportar
          </div>
        </Cell>
      </Grid>

      <SectionBar title="Cómo se reparten" />
      <div className="bg-layer">
        <StatusBar counts={buckets} total={totals.total} />
      </div>

      {/* --------------------------- Tendencia ---------------------------- */}
      <SectionBar
        title="Evolución trimestral"
        hint={t.quarters.length ? `${t.quarters.length} trimestres` : undefined}
      />
      <div className="bg-layer">
        <TrendChart
          points={t.quarters.map((q) => ({
            label: q.period.label.replace(` ${t.period.year}`, ""),
            value: q.averagePercent,
            count: q.count,
          }))}
        />
      </div>

      {/* --------------------------- Objetivos ---------------------------- */}
      <SectionBar title="Estado por objetivo macro" hint={`${t.objectives.length}`} />
      <Grid className="grid-cols-1">
        {t.objectives.map((o) => (
          <Cell key={o.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs tabular-nums text-tx-3">
                    {String(o.index).padStart(2, "0")}
                  </span>
                  <span className="text-sm font-medium">{o.shortName}</span>
                  <StatusTag status={o.status} />
                  {!o.contributes ? (
                    <span className="inline-flex h-6 items-center rounded-xl bg-none-bg px-2.5 text-xs text-tx-2">
                      No aporta
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-tx-2">{o.title}</p>
                <div className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-tx-3">
                  <span>{o.indicators} indicadores</span>
                  <span>{o.areas} áreas aportan</span>
                  {o.missing > 0 ? <span>{o.missing} sin reportar</span> : null}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-2xl font-normal tabular-nums leading-none">
                  {o.averagePercent === null ? "—" : `${o.averagePercent}%`}
                </div>
              </div>
            </div>
          </Cell>
        ))}
      </Grid>

      {/* ----------------------------- Áreas ------------------------------ */}
      <SectionBar title="Avance por área" hint="de menor a mayor" />
      <div className="bg-layer">
        <RankingBars rows={ranking} />
      </div>

      {/* --------------------------- Pendientes --------------------------- */}
      {sinReportar.length > 0 ? (
        <>
          <SectionBar
            title="Indicadores sin ningún reporte"
            hint={`${sinReportar.length}`}
          />
          <Cell>
            <p className="mb-3 text-xs text-tx-3">
              Nunca han registrado avance. No es lo mismo que ir mal: es que no se sabe cómo van.
            </p>
            <ul className="space-y-1.5">
              {sinReportar.map((i) => (
                <li key={`${i.legacySource}-${i.id}`} className="text-xs leading-snug">
                  <span className="text-tx-3">{i.area?.name ?? "—"} · </span>
                  {i.name}
                </li>
              ))}
            </ul>
          </Cell>
        </>
      ) : null}

      {/* ----------------------------- Detalle ---------------------------- */}
      <SectionBar title="Detalle de indicadores" hint={`${t.indicators.length}`} />
      <div className="overflow-x-auto bg-layer">
        <table className="w-full min-w-[720px] border-collapse text-xs">
          <thead>
            <tr className="border-b border-border-strong text-left">
              <th className="p-2.5 font-semibold">Indicador</th>
              <th className="p-2.5 font-semibold">Área</th>
              <th className="p-2.5 text-right font-semibold">Meta</th>
              <th className="p-2.5 text-right font-semibold">Valor</th>
              <th className="p-2.5 text-right font-semibold">Avance</th>
              <th className="p-2.5 font-semibold">Estado</th>
              <th className="p-2.5 font-semibold">Último</th>
            </tr>
          </thead>
          <tbody>
            {t.indicators.map((i) => (
              <tr key={`${i.legacySource}-${i.id}`} className="border-b border-border align-top">
                <td className="max-w-[320px] p-2.5 leading-snug">{i.name}</td>
                <td className="p-2.5 text-tx-2">{i.area?.name ?? "—"}</td>
                <td className="p-2.5 text-right tabular-nums">
                  {i.target !== null ? formatNumber(i.target) : "—"}
                </td>
                <td className="p-2.5 text-right tabular-nums">
                  {i.latest?.value !== null && i.latest?.value !== undefined
                    ? formatNumber(i.latest.value)
                    : "—"}
                </td>
                <td className="p-2.5 text-right tabular-nums">
                  {i.latest ? `${Math.round(i.latest.percent)}%` : "—"}
                </td>
                <td className="p-2.5">
                  <StatusTag status={i.latest?.status ?? null} />
                </td>
                <td className="p-2.5 whitespace-nowrap text-tx-2">
                  {i.latest?.period?.label ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="px-6 py-8 text-xs text-tx-3">
        Semáforo: verde 80% o más · naranja entre 40% y 79% · rojo por debajo de 40%. El avance
        promedio se calcula solo sobre indicadores con reporte, así que un área con pocos reportes
        puede mostrar un promedio alto y poca cobertura — las dos cifras se leen juntas.
      </div>
    </>
  );
}
