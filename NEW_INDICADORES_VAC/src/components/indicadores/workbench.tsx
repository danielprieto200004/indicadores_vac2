"use client";

import { useMemo, useState } from "react";
import { Search, X, Paperclip, Link2, ShieldCheck } from "lucide-react";

import { ReportPanel } from "@/components/indicadores/report-panel";
import { STATUS_UI, STATUS_ORDER, textColorForPercent } from "@/lib/status-ui";
import { STATUS_PRIORITY, statusKeyOf, type StatusKey } from "@/lib/status";
import type { Report } from "@/server/domain";
import { formatNumber } from "@/lib/utils";

export type WorkbenchIndicator = {
  id: string;
  source: "contribution" | "own";
  name: string;
  areaId: string;
  areaName: string;
  objectiveShort: string | null;
  target: number | null;
  targetDescription: string | null;
  value: number | null;
  percent: number | null;
  status: StatusKey;
  lastPeriodLabel: string | null;
  files: number;
  links: number;
  estado: string;
  /** Bitácora completa, de la entrega más reciente a la más antigua. */
  history: Report[];
  /** Reporte ya registrado en el periodo abierto, si lo hay. */
  currentReport: { currentValue: number | null; percent: number } | null;
};

/**
 * Mesa de trabajo de indicadores.
 *
 * Es una TABLA densa y no una lista de tarjetas porque aquí se viene a
 * trabajar: alguien de Internacionalización tiene 35 indicadores y necesita
 * verlos de un vistazo para saber por dónde empezar, no desplazarse por 35
 * tarjetas.
 *
 * Reportar abre un PANEL LATERAL y no una página aparte. Con eso la lista
 * se queda detrás con su filtro y su posición intactos: se reporta uno, se
 * cierra, se sigue con el siguiente. Ir y volver de una página pierde las
 * dos cosas en cada indicador.
 */
export function Workbench({
  indicators,
  periodId,
  periodLabel,
  isAdmin,
  scopeLabel,
}: {
  indicators: WorkbenchIndicator[];
  periodId: string | null;
  periodLabel: string | null;
  isAdmin: boolean;
  scopeLabel: string;
}) {
  const [busca, setBusca] = useState("");
  const [activos, setActivos] = useState<Set<StatusKey>>(new Set());
  const [abierto, setAbierto] = useState<string | null>(null);

  const conteos = useMemo(() => {
    const c: Record<StatusKey, number> = { verde: 0, naranja: 0, rojo: 0, sin_dato: 0 };
    for (const i of indicators) c[i.status]++;
    return c;
  }, [indicators]);

  const filas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return indicators
      .filter((i) => {
        if (activos.size && !activos.has(i.status)) return false;
        if (!q) return true;
        return `${i.name} ${i.areaName}`.toLowerCase().includes(q);
      })
      // Lo que no ha reportado primero, luego lo más bajo: el orden en que
      // conviene atacarlos.
      .sort(
        (a, b) =>
          Number(a.percent === null) - Number(b.percent === null) ||
          (a.percent ?? 0) - (b.percent ?? 0),
      );
  }, [indicators, busca, activos]);

  function alternar(k: StatusKey) {
    setActivos((prev) => {
      const n = new Set(prev);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  }

  const actual = indicators.find((i) => i.id === abierto) ?? null;

  return (
    <>
      {/* ------------------------- Barra de rol -------------------------- */}
      <div className="flex flex-wrap items-center gap-3 border-b border-border bg-layer px-6 py-3">
        <span
          className={`px-[9px] py-[3px] text-[11px] font-semibold uppercase tracking-[.32px] ${
            isAdmin ? "bg-amarillo text-azul" : "bg-azul-wash text-azul"
          }`}
        >
          {isAdmin ? "Administrador" : "Reporta"}
        </span>
        <span className="text-[13px] text-tx-2">
          {isAdmin ? (
            <>
              <ShieldCheck className="mr-1 inline size-3.5" aria-hidden="true" />
              Puedes ver y corregir el reporte de <b className="font-semibold text-tx">cualquier área</b>.
            </>
          ) : (
            <>
              Solo ves los indicadores de <b className="font-semibold text-tx">{scopeLabel}</b>.
            </>
          )}
        </span>
      </div>

      {/* ------------------------ Búsqueda y fichas ---------------------- */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-layer px-4 py-3">
        <div className="relative min-w-[200px] max-w-[320px] flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-tx-3"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Buscar indicador"
            placeholder="Buscar…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="h-9 w-full border-0 border-b border-border-strong bg-layer-2 pl-8 pr-8 text-[13px] focus:border-azul focus:outline-none"
          />
          {busca ? (
            <button
              type="button"
              onClick={() => setBusca("")}
              aria-label="Borrar búsqueda"
              className="absolute right-1.5 top-1.5 size-6 text-tx-3 hover:text-tx"
            >
              <X className="mx-auto size-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_ORDER.map((k) => {
            const n = conteos[k];
            const on = activos.has(k);
            return (
              <button
                key={k}
                type="button"
                disabled={n === 0}
                aria-pressed={on}
                onClick={() => alternar(k)}
                className={`inline-flex h-[30px] items-center gap-1.5 rounded-[15px] px-2.5 text-[12.5px] disabled:opacity-40 ${
                  on ? "bg-azul font-semibold text-white" : "bg-layer-2 text-tx-2 hover:bg-layer-hover"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ background: STATUS_UI[k].solid }}
                />
                {STATUS_UI[k].label} <b className={on ? "opacity-80" : "opacity-65"}>{n}</b>
              </button>
            );
          })}
        </div>

        <div className="ml-auto flex items-center gap-3">
          <span className="text-[12.5px] text-tx-3">
            {filas.length} de {indicators.length}
          </span>
          {busca || activos.size ? (
            <button
              type="button"
              onClick={() => {
                setBusca("");
                setActivos(new Set());
              }}
              className="text-[13px] text-azul-claro hover:underline"
            >
              Quitar filtros
            </button>
          ) : null}
        </div>
      </div>

      {/* ------------------------------ Tabla ---------------------------- */}
      <div className="max-h-[calc(100vh-300px)] min-h-[320px] overflow-y-auto border-b border-border bg-layer">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              <th className="w-1 p-0" />
              {["Indicador", "Valor / meta", "Avance", "Evidencia", ""].map((h, idx) => (
                <th
                  key={h || idx}
                  className={`sticky top-0 z-[2] border-b border-border-strong bg-layer-2 p-[10px_12px] text-[11.5px] font-semibold uppercase tracking-[.32px] text-tx-2 ${
                    idx === 1 || idx === 2 || idx === 4 ? "text-right" : "text-left"
                  }`}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-tx-3">
                  <b className="block text-tx">Ningún indicador coincide</b>
                  Ajusta la búsqueda o los filtros.
                </td>
              </tr>
            ) : (
              filas.map((i) => {
                const s = STATUS_UI[i.status];
                const sinEvidencia = i.files + i.links === 0;
                return (
                  <tr key={`${i.source}-${i.id}`} className="hover:bg-layer-hover">
                    <td className="w-1 p-0">
                      <span
                        aria-hidden="true"
                        className="block h-12 w-1"
                        style={{ background: s.solid }}
                      />
                    </td>
                    <td className="p-[10px_12px]">
                      <div className="font-medium leading-[1.35]">{i.name}</div>
                      <div className="mt-0.5 text-[11.5px] text-tx-3">
                        {isAdmin ? `${i.areaName} · ` : ""}
                        {i.objectiveShort ?? "Sin objetivo macro"}
                        {i.lastPeriodLabel ? ` · reportó ${i.lastPeriodLabel}` : ""}
                      </div>
                    </td>
                    <td className="p-[10px_12px] text-right tabular-nums text-tx-2">
                      {i.target === null
                        ? "sin meta"
                        : i.value === null
                          ? `meta ${formatNumber(i.target)}`
                          : `${formatNumber(i.value)} / ${formatNumber(i.target)}`}
                    </td>
                    <td className="p-[10px_12px] text-right">
                      <span
                        className="text-[14px] tabular-nums"
                        style={{ color: textColorForPercent(i.percent) }}
                      >
                        {i.percent === null ? "—" : `${i.percent}%`}
                      </span>
                    </td>
                    <td className="p-[10px_12px]">
                      {sinEvidencia ? (
                        <span className="text-[11.5px] font-semibold text-warn-tx">
                          Sin evidencia
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] text-tx-3">
                          <Paperclip className="size-3" aria-hidden="true" />
                          {i.files}
                          <span className="text-border-strong">·</span>
                          <Link2 className="size-3" aria-hidden="true" />
                          {i.links}
                        </span>
                      )}
                    </td>
                    <td className="p-[10px_12px] text-right">
                      <button
                        type="button"
                        onClick={() => setAbierto(i.id)}
                        disabled={!periodId || i.estado !== "activo"}
                        title={
                          i.estado !== "activo"
                            ? "En revisión: no se puede reportar todavía"
                            : !periodId
                              ? "No hay trimestre abierto"
                              : undefined
                        }
                        className="h-8 whitespace-nowrap bg-azul px-3.5 text-[13px] font-semibold text-white hover:bg-azul-claro disabled:opacity-40"
                      >
                        {i.estado !== "activo"
                          ? "En revisión"
                          : i.currentReport
                            ? "Actualizar"
                            : "Reportar"}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {actual && periodId && periodLabel ? (
        <ReportPanel
          indicator={actual}
          periodId={periodId}
          periodLabel={periodLabel}
          isAdmin={isAdmin}
          onClose={() => setAbierto(null)}
        />
      ) : null}
    </>
  );
}
