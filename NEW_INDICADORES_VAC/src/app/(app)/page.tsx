import { TriangleAlert } from "lucide-react";

import { requireMember } from "@/server/auth/guards";
import { getTablero } from "@/server/repositories/tablero";
import { Filters } from "@/components/tablero/filters";
import { IndicatorTable } from "@/components/tablero/indicator-table";
import { Bar, Cell, Grid, SectionBar, StatusTag } from "@/components/ui/bits";
import { STATUS_ORDER, STATUS_UI, colorForPercent, textColorForPercent } from "@/lib/status-ui";
import { formatNumber } from "@/lib/utils";

export const metadata = { title: "Tablero" };

export default async function TableroPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireMember();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

  const t = await getTablero(profile, {
    areaId: one(sp.area),
    objectiveId: one(sp.objetivo),
  });

  const { totals } = t;
  const buckets = [
    { k: "verde" as const, n: totals.ok },
    { k: "naranja" as const, n: totals.warn },
    { k: "rojo" as const, n: totals.danger },
    { k: "sin_dato" as const, n: totals.missing },
  ].filter((b) => b.n > 0);

  // Comparación entre el primer y el último trimestre con datos.
  const first = t.quarters[0];
  const last = t.quarters[t.quarters.length - 1];
  const jump =
    t.quarters.length >= 2 && first.averagePercent !== null && last.averagePercent !== null
      ? last.averagePercent - first.averagePercent
      : null;

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <div className="text-xs text-tx-2">Vicerrectoría Académica / Plan de desarrollo {t.period.year}</div>
        <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Tablero de objetivos macro</h1>
      </div>

      <Filters
        areas={t.areas.map((a) => ({ id: a.id, name: a.name }))}
        objectives={t.objectives.map((o) => ({ id: o.id, shortName: o.shortName }))}
      />

      <div className="border-b border-border bg-azul-wash px-6 py-2.5 text-[13px] text-azul">
        {t.scope.areaName || t.scope.objectiveName ? (
          <>
            Viendo <b className="font-semibold">{t.scope.count} indicadores</b>
            {t.scope.areaName ? (
              <>
                {" "}de <b className="font-semibold">{t.scope.areaName}</b>
              </>
            ) : null}
            {t.scope.objectiveName ? (
              <>
                {" "}en <b className="font-semibold">{t.scope.objectiveName}</b>
              </>
            ) : null}
            .
          </>
        ) : (
          <>
            Viendo <b className="font-semibold">los {totals.total} indicadores</b> de{" "}
            {t.areas.length} áreas, en {t.objectives.length} objetivos macro.
          </>
        )}
      </div>

      {totals.missing > 0 ? (
        <div className="flex items-start gap-3 border-l-[3px] border-danger bg-danger-bg px-6 py-3.5">
          <TriangleAlert className="mt-0.5 size-[18px] shrink-0 text-danger" aria-hidden="true" />
          <p className="text-sm">
            <b className="font-semibold">{totals.missing} indicadores sin reporte</b> de{" "}
            {totals.total} en este alcance.
          </p>
        </div>
      ) : null}

      {/* ── Avance + reparto de estados ── */}
      <Grid className="grid-cols-2 md:grid-cols-4">
        <Cell>
          <div className="text-xs tracking-[.32px] text-tx-2">Avance</div>
          <div className="tn mt-2.5 text-[56px] font-light leading-none">
            {totals.averagePercent ?? "—"}
            {totals.averagePercent !== null ? <span className="text-[30px]">%</span> : null}
          </div>
          <div className="mt-2 text-[13px] text-tx-2">
            {totals.reported
              ? `promedio de ${totals.reported} con reporte`
              : "ninguno tiene reporte"}
          </div>
        </Cell>

        <Cell className="col-span-2 md:col-span-3">
          <div className="text-xs tracking-[.32px] text-tx-2">
            Los {totals.total} indicadores de este alcance
          </div>
          <div
            className="mt-1 flex h-[52px] gap-0.5"
            role="img"
            aria-label={buckets.map((b) => `${b.n} ${STATUS_UI[b.k].label}`).join(", ")}
          >
            {buckets.map((b) => (
              <div
                key={b.k}
                className="tn flex min-w-0 items-center justify-center overflow-hidden text-xl font-semibold text-white"
                style={{ flex: b.n, background: STATUS_UI[b.k].solid }}
                title={`${STATUS_UI[b.k].label}: ${b.n}`}
              >
                {b.n}
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-0.5">
            {buckets.map((b) => (
              <div key={b.k} className="min-w-0 pr-1.5" style={{ flex: b.n }}>
                <div className="text-[13px] font-semibold">{STATUS_UI[b.k].label}</div>
                <div className="text-[11.5px] text-tx-3">{STATUS_UI[b.k].hint}</div>
              </div>
            ))}
          </div>
        </Cell>
      </Grid>

      {/* ── Comparación entre trimestres ── */}
      {t.quarters.length >= 2 ? (
        <Grid className="mt-px grid-cols-1">
          <Cell>
            <div className="text-xs tracking-[.32px] text-tx-2">
              Avance de quienes reportaron en cada trimestre
            </div>
            <div className="mt-3.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
              {[first, last].map((q, idx) => (
                <div key={q.period.id} className={idx === 1 ? "order-3 text-center" : "text-center"}>
                  <div
                    className="tn text-[40px] font-light leading-none"
                    style={{ color: idx === 1 ? "var(--azul-claro)" : undefined }}
                  >
                    {q.averagePercent}
                    <span className="text-2xl">%</span>
                  </div>
                  <Bar
                    percent={q.averagePercent}
                    color={idx === 1 ? "var(--azul-claro)" : "var(--azul)"}
                    className="mt-2.5"
                    height="h-2.5"
                  />
                  <div className="mt-1.5 text-[12.5px] text-tx-2">
                    <b className="block font-semibold text-tx">{q.period.label}</b>
                    {q.count} indicadores
                  </div>
                </div>
              ))}

              <div className="order-2 px-1 text-center">
                {jump !== null ? (
                  <span
                    className="inline-block px-3 py-1.5 text-[15px] font-semibold"
                    style={{
                      background: jump >= 0 ? "var(--ok-bg)" : "var(--danger-bg)",
                      color: jump >= 0 ? "var(--ok-tx)" : "var(--danger-tx)",
                    }}
                  >
                    {jump >= 0 ? "+" : ""}
                    {jump} puntos
                  </span>
                ) : (
                  <span className="text-sm text-tx-3">sin comparación</span>
                )}
              </div>
            </div>
          </Cell>
        </Grid>
      ) : null}

      {/* ── Objetivos macro ── */}
      <SectionBar
        title="Estado por objetivo macro"
        hint={
          t.scope.areaName
            ? `Cómo aporta ${t.scope.areaName}`
            : "Promedio de los indicadores que las áreas aportan a cada objetivo"
        }
      />
      <Grid className="grid-cols-1 border-t border-border sm:grid-cols-2 xl:grid-cols-5">
        {t.objectives.map((o) => {
          const c = colorForPercent(o.averagePercent);
          return (
            <div
              key={o.id}
              className={`flex flex-col gap-2.5 border-t-[3px] p-4 ${o.contributes ? "bg-layer" : "bg-layer-2"}`}
              style={{ borderTopColor: o.contributes ? c : "transparent" }}
            >
              <span className="font-mono text-[11px] text-tx-3">
                OBJ. MACRO {String(o.index).padStart(2, "0")}
              </span>
              <span
                className="line-clamp-2 h-[2.6em] text-base font-semibold leading-tight"
                title={o.title}
              >
                {o.shortName}
              </span>
              <span className="line-clamp-4 h-[5.8em] border-l-2 border-amarillo pl-2.5 text-xs leading-relaxed text-tx-2">
                <b className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-[.3px] text-tx-3">
                  Meta institucional
                </b>
                {o.target || "—"}
              </span>

              {o.contributes ? (
                <>
                  <span
                    className="tn text-[32px] font-light leading-none"
                    style={{ color: textColorForPercent(o.averagePercent) }}
                  >
                    {o.averagePercent === null ? "—" : `${o.averagePercent}%`}
                  </span>
                  <Bar percent={o.averagePercent} color={c} />
                  <StatusTag status={o.status} className="self-start" />
                  <span className="mt-auto text-xs text-tx-2">
                    {o.indicators} indicadores
                    {o.missing ? ` · ${o.missing} sin reportar` : ""}
                  </span>
                </>
              ) : (
                <>
                  <span className="border border-dashed border-border-strong p-2 text-center text-[13px] font-semibold text-tx-3">
                    No aporta
                  </span>
                  <span className="mt-auto text-xs text-tx-2">
                    No tiene indicadores en este objetivo
                  </span>
                </>
              )}
            </div>
          );
        })}
      </Grid>

      {/* ── Cobertura ── */}
      {!t.scope.areaName ? (
        <>
          <SectionBar
            title="Quién aporta a qué"
            hint={`${t.areas.reduce((s, a) => s + a.coverage.filter((c) => !c).length, 0)} de ${
              t.areas.length * t.objectives.length
            } cruces vacíos`}
          />
          <Grid className="grid-cols-1 border-t border-border">
            <Cell className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-separate border-spacing-0.5 text-sm">
                <caption className="sr-only">
                  Qué área aporta a qué objetivo macro
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className="w-2/5 pb-1.5 text-left text-[11.5px] text-tx-2">
                      Área
                    </th>
                    {t.objectives.map((o) => (
                      <th
                        key={o.id}
                        scope="col"
                        className="px-0.5 pb-1.5 align-bottom text-center text-[11.5px] font-semibold leading-tight text-tx-2"
                      >
                        {o.shortName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.areas.map((a) => (
                    <tr key={a.id}>
                      <th scope="row" className="pr-2.5 text-left text-[13px] font-normal">
                        {a.name}
                        <small className="block text-[11px] text-tx-3">
                          {a.indicators} indicadores · aporta a {a.coverage.filter(Boolean).length}{" "}
                          de {t.objectives.length}
                        </small>
                      </th>
                      {a.coverage.map((yes, k) => (
                        <td key={k} className="p-0">
                          <div
                            className={`grid h-[30px] place-items-center text-xs ${
                              yes ? "bg-azul-wash font-semibold text-azul" : "bg-layer-2 text-tx-3"
                            }`}
                          >
                            {yes ? "●" : "·"}
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>

              {t.withoutObjective.length ? (
                <p className="mt-3 text-xs text-danger-tx">
                  <b className="font-semibold">
                    {t.withoutObjective.join(", ")} no aporta a ningún objetivo macro.
                  </b>{" "}
                  Sus indicadores son propios: no cuentan para el plan.
                </p>
              ) : null}
            </Cell>
          </Grid>
        </>
      ) : null}

      {/* ── Áreas ── */}
      <SectionBar title="Avance por área" hint={`${t.areas.length} áreas, de menor a mayor`} />
      <Grid className="grid-cols-1 border-t border-border">
        <Cell>
          {t.areas.map((a) => (
            <div
              key={a.id}
              className="grid grid-cols-[minmax(0,1fr)_52px] items-center gap-4 border-b border-border py-2.5 last:border-0 sm:grid-cols-[minmax(0,1fr)_220px_52px]"
            >
              <div className="min-w-0">
                <div className="text-sm">{a.name}</div>
                <div className="text-xs text-tx-3">
                  {a.reported} de {a.indicators} reportados
                </div>
              </div>
              <Bar
                percent={a.averagePercent}
                color={colorForPercent(a.averagePercent)}
                className="hidden sm:block"
                height="h-2.5"
              />
              <span className="tn text-right font-mono text-sm">
                {a.averagePercent === null ? "—" : `${a.averagePercent}%`}
              </span>
            </div>
          ))}
        </Cell>
      </Grid>

      {/* ── Tabla de indicadores ── */}
      <SectionBar title="Indicadores" hint="Filtra aquí mismo, sin volver arriba" />
      <IndicatorTable indicators={t.indicators} />

      <div className="flex flex-wrap gap-5 bg-layer px-4 py-3.5">
        {STATUS_ORDER.map((k) => {
          const s = STATUS_UI[k];
          const Icon = s.icon;
          return (
            <span key={k} className="inline-flex items-center gap-2 text-xs text-tx-2">
              <Icon className="size-3.5" style={{ color: s.solid }} aria-hidden="true" />
              {s.label} · {s.hint}
            </span>
          );
        })}
      </div>

      <p className="px-6 py-5 text-xs text-tx-3">
        {formatNumber(totals.total)} indicadores · corte al {t.period.end}
      </p>
    </>
  );
}
