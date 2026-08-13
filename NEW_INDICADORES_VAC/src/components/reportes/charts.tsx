/**
 * GRÁFICAS DEL REPORTE — SVG en línea, sin librerías.
 *
 * Son componentes de servidor a propósito: el reporte se imprime, y una
 * gráfica que necesita JavaScript para dibujarse puede salir en blanco en el
 * PDF. SVG plano se imprime vectorial y nítido a cualquier tamaño.
 *
 * Los colores salen de los tokens de estado, que están validados para
 * daltonismo. Ninguna gráfica usa el color como única señal: todas llevan
 * etiqueta o valor al lado.
 */

import { STATUS_UI, colorForPercent } from "@/lib/status-ui";
import type { StatusKey } from "@/lib/status";

/* ------------------------- Tendencia trimestral ------------------------ */

export function TrendChart({
  points,
  height = 150,
}: {
  points: { label: string; value: number | null; count: number }[];
  height?: number;
}) {
  const conDato = points.filter((p) => p.value !== null);
  if (conDato.length < 2) {
    return (
      <p className="p-4 text-sm text-tx-3">
        Hace falta al menos dos trimestres con reportes para dibujar una tendencia.
      </p>
    );
  }

  const W = 640;
  const H = height;
  const padX = 34;
  const padTop = 16;
  const padBottom = 26;
  const plotW = W - padX * 2;
  const plotH = H - padTop - padBottom;

  const x = (i: number) => padX + (plotW * i) / Math.max(1, points.length - 1);
  const y = (v: number) => padTop + plotH * (1 - v / 100);

  const linea = points
    .map((p, i) => (p.value === null ? null : `${x(i)},${y(p.value)}`))
    .filter(Boolean)
    .join(" ");

  return (
    <figure className="p-4">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={`Avance promedio por trimestre: ${points
          .map((p) => `${p.label} ${p.value === null ? "sin datos" : `${p.value}%`}`)
          .join(", ")}`}
      >
        {/* Retícula discreta: referencia, no protagonista. */}
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line
              x1={padX}
              x2={W - padX}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--border)"
              strokeWidth={v === 0 ? 1 : 0.5}
            />
            <text x={padX - 7} y={y(v) + 3.5} textAnchor="end" fontSize="9" fill="var(--tx-3)">
              {v}
            </text>
          </g>
        ))}

        <polyline points={linea} fill="none" stroke="var(--azul)" strokeWidth={2} />

        {points.map((p, i) =>
          p.value === null ? null : (
            <g key={p.label}>
              {/* Anillo del color de la superficie: separa el punto de la línea. */}
              <circle cx={x(i)} cy={y(p.value)} r={5.5} fill="var(--layer)" />
              <circle cx={x(i)} cy={y(p.value)} r={4} fill={colorForPercent(p.value)} />
              <text
                x={x(i)}
                y={y(p.value) - 11}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="var(--tx)"
              >
                {p.value}%
              </text>
            </g>
          ),
        )}

        {points.map((p, i) => (
          <text
            key={`l-${p.label}`}
            x={x(i)}
            y={H - 8}
            textAnchor="middle"
            fontSize="10"
            fill="var(--tx-2)"
          >
            {p.label}
          </text>
        ))}
      </svg>
      <figcaption className="mt-1 text-xs text-tx-3">
        Promedio de avance de los indicadores con reporte en cada trimestre. Un trimestre sin
        reportes no dibuja punto.
      </figcaption>
    </figure>
  );
}

/* --------------------- Distribución del semáforo ----------------------- */

export function StatusBar({
  counts,
  total,
}: {
  counts: { key: StatusKey; n: number }[];
  total: number;
}) {
  const visibles = counts.filter((c) => c.n > 0);
  if (total === 0) return null;

  return (
    <figure className="p-4">
      {/* Segmentos separados por 2px de superficie: se distinguen sin borde. */}
      <div className="flex h-7 w-full gap-[2px]">
        {visibles.map((c) => (
          <div
            key={c.key}
            className="min-w-[3px]"
            style={{
              width: `${(c.n / total) * 100}%`,
              background: STATUS_UI[c.key].solid,
            }}
            title={`${STATUS_UI[c.key].label}: ${c.n}`}
          />
        ))}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
        {visibles.map((c) => (
          <li key={c.key} className="flex items-center gap-1.5 text-xs">
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0"
              style={{ background: STATUS_UI[c.key].solid }}
            />
            <span className="text-tx-2">{STATUS_UI[c.key].label}</span>
            <b className="font-semibold tabular-nums">{c.n}</b>
            <span className="text-tx-3">({Math.round((c.n / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/* -------------------------- Ranking por área --------------------------- */

export function RankingBars({
  rows,
}: {
  rows: { label: string; value: number | null; detail: string }[];
}) {
  if (rows.length === 0) return null;

  return (
    <figure className="p-4">
      <ol className="space-y-2.5">
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_44px] items-center gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-xs" title={r.label}>
                  {r.label}
                </span>
                <span className="shrink-0 text-[11px] text-tx-3">{r.detail}</span>
              </div>
              <div className="mt-1 h-2 w-full bg-border">
                <div
                  className="h-full"
                  style={{
                    width: `${r.value ?? 0}%`,
                    background: colorForPercent(r.value),
                  }}
                />
              </div>
            </div>
            <span className="text-right text-sm tabular-nums">
              {r.value === null ? <span className="text-tx-3">—</span> : `${r.value}%`}
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
