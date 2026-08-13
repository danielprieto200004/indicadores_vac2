"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";

import { cn, formatNumber } from "@/lib/utils";
import { statusKeyOf, type StatusKey } from "@/lib/status";
import { STATUS_ORDER, STATUS_UI, styleOf } from "@/lib/status-ui";
import type { Indicator } from "@/server/domain";

type Col = "name" | "objective" | "quarter" | "percent";

/**
 * Tabla de indicadores con búsqueda, chips de estado y orden por columna.
 *
 * Sus filtros son LOCALES a propósito: si "solo los rojos" cambiara el
 * avance institucional de arriba, el tablero mentiría.
 */
export function IndicatorTable({ indicators }: { indicators: Indicator[] }) {
  const [query, setQuery] = useState("");
  const [chips, setChips] = useState<Set<StatusKey>>(new Set());
  const [sort, setSort] = useState<{ col: Col; dir: "asc" | "desc" }>({
    col: "percent",
    dir: "asc",
  });

  const counts = useMemo(() => {
    const c = {} as Record<StatusKey, number>;
    for (const k of STATUS_ORDER) c[k] = 0;
    for (const i of indicators) c[statusKeyOf(i.latest?.status)]++;
    return c;
  }, [indicators]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = indicators.filter((i) => {
      if (chips.size && !chips.has(statusKeyOf(i.latest?.status))) return false;
      if (!q) return true;
      return `${i.name} ${i.area?.name ?? ""}`.toLowerCase().includes(q);
    });

    const dir = sort.dir === "asc" ? 1 : -1;
    const key = (i: Indicator) => {
      if (sort.col === "percent") return i.latest?.percent ?? -1;
      if (sort.col === "objective") return i.objectiveTitle ?? "zzz";
      if (sort.col === "quarter") return i.latest?.period?.id ?? "zzz";
      return `${i.name} ${i.area?.name ?? ""}`;
    };

    return [...filtered].sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      if (typeof ka === "number" && typeof kb === "number") return (ka - kb) * dir;
      return String(ka).localeCompare(String(kb), "es") * dir;
    });
  }, [indicators, query, chips, sort]);

  function toggle(k: StatusKey) {
    const next = new Set(chips);
    next.has(k) ? next.delete(k) : next.add(k);
    setChips(next);
  }

  function orderBy(col: Col) {
    setSort((s) => ({ col, dir: s.col === col && s.dir === "asc" ? "desc" : "asc" }));
  }

  const filtering = query !== "" || chips.size > 0;

  const Th = ({ col, children, right }: { col: Col; children: React.ReactNode; right?: boolean }) => (
    <th
      scope="col"
      aria-sort={
        sort.col === col ? (sort.dir === "asc" ? "ascending" : "descending") : undefined
      }
      className="sticky top-0 z-[2] border-b border-border-strong bg-layer-2 p-0 text-left"
    >
      <button
        type="button"
        onClick={() => orderBy(col)}
        className={cn(
          "flex w-full items-center gap-1.5 px-3 py-2.5 text-[11.5px] font-semibold uppercase tracking-[.32px] hover:bg-layer-hover",
          right && "justify-end",
          sort.col === col ? "text-azul" : "text-tx-2",
        )}
      >
        {children}
        <span className={sort.col === col ? "text-[10px]" : "text-[10px] opacity-0"}>
          {sort.dir === "asc" ? "▲" : "▼"}
        </span>
      </button>
    </th>
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5 border-t border-border bg-layer px-4 py-3 no-print">
        <label className="relative min-w-[200px] max-w-[320px] flex-1">
          <Search className="absolute left-2.5 top-2.5 size-4 text-tx-3" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar indicador o área…"
            aria-label="Buscar indicador"
            className="h-9 w-full border-0 border-b border-border-strong bg-layer-2 pl-8 pr-8 text-sm"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Borrar búsqueda"
              className="absolute right-1.5 top-1.5 p-1 text-tx-3"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </label>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_ORDER.map((k) => {
            const s = STATUS_UI[k];
            const n = counts[k];
            const on = chips.has(k);
            return (
              <button
                key={k}
                type="button"
                disabled={n === 0}
                aria-pressed={on}
                onClick={() => toggle(k)}
                className={cn(
                  "inline-flex h-[30px] items-center gap-1.5 rounded-[15px] px-2.5 text-[12.5px] disabled:opacity-40",
                  on ? "bg-azul font-semibold text-white" : "bg-layer-2 text-tx-2 hover:bg-layer-hover",
                )}
              >
                <span className="size-2 rounded-full" style={{ background: s.solid }} />
                {s.label} <b className="font-semibold opacity-70">{n}</b>
              </button>
            );
          })}
        </div>

        <div className="ml-auto flex items-center gap-3">
          {filtering ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setChips(new Set());
              }}
              className="text-sm text-azul-claro hover:underline"
            >
              Quitar filtros de la tabla
            </button>
          ) : null}
          <span className="text-[12.5px] text-tx-3">
            {filtering ? `${rows.length} de ${indicators.length}` : `${indicators.length} indicadores`}
          </span>
        </div>
      </div>

      <div className="max-h-[440px] overflow-y-auto border-t border-border bg-layer">
        <table className="w-full border-collapse text-[13px]">
          <caption className="sr-only">
            Indicadores del alcance seleccionado, con su avance y último reporte
          </caption>
          <thead>
            <tr>
              <th className="w-1 p-0" />
              <Th col="name">Indicador</Th>
              <Th col="objective">Objetivo macro</Th>
              <Th col="quarter" right>
                Reporte
              </Th>
              <th
                scope="col"
                className="sticky top-0 z-[2] border-b border-border-strong bg-layer-2 px-3 py-2.5 text-right text-[11.5px] font-semibold uppercase tracking-[.32px] text-tx-2"
              >
                Valor / meta
              </th>
              <Th col="percent" right>
                Avance
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-tx-3">
                  <b className="block text-tx">Ningún indicador coincide</b>
                  Ajusta la búsqueda o quita alguno de los filtros de la tabla.
                </td>
              </tr>
            ) : (
              rows.map((i) => {
                const s = styleOf(i.latest?.status);
                return (
                  <tr key={i.id} className="hover:bg-layer-hover">
                    <td className="w-1 p-0">
                      <span className="block h-[46px] w-1" style={{ background: s.solid }} />
                    </td>
                    <td className="border-b border-border px-3 py-2.5">
                      <div className="font-medium leading-snug">{i.name}</div>
                      <div className="mt-0.5 text-[11.5px] text-tx-3">{i.area?.name}</div>
                    </td>
                    <td className="border-b border-border px-3 py-2.5 text-xs text-tx-2">
                      {i.objectiveTitle ? (
                        <span title={i.objectiveTitle}>{i.objectiveTitle.slice(0, 46)}…</span>
                      ) : (
                        <span className="text-tx-3">Sin objetivo macro</span>
                      )}
                    </td>
                    <td className="tn border-b border-border px-3 py-2.5 text-right text-xs">
                      {i.latest?.period ? (
                        `Q${i.latest.period.quarter}`
                      ) : (
                        <span className="text-warn-tx">sin reporte</span>
                      )}
                    </td>
                    <td className="tn border-b border-border px-3 py-2.5 text-right text-tx-2">
                      {i.target === null
                        ? "sin meta"
                        : i.latest?.value === null || i.latest === null
                          ? `meta ${formatNumber(i.target)}`
                          : `${formatNumber(i.latest.value)} / ${formatNumber(i.target)}`}
                    </td>
                    <td className="border-b border-border px-3 py-2.5 text-right">
                      <span className="mr-2 inline-block h-1.5 w-16 bg-border align-middle">
                        <span
                          className="block h-full"
                          style={{ width: `${i.latest?.percent ?? 0}%`, background: s.solid }}
                        />
                      </span>
                      <span className="tn font-mono text-sm" style={{ color: s.fg }}>
                        {i.latest ? `${Math.round(i.latest.percent)}%` : "—"}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
