import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const DATE_FMT = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "America/Bogota",
});

const DATE_SHORT_FMT = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "short",
  timeZone: "America/Bogota",
});

/** "15 jul 2026" */
export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(`${value}T12:00:00Z`) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return DATE_FMT.format(d).replace(".", "");
}

/** "15 jul" — para tablas densas */
export function formatDateShort(value: string | Date | null | undefined) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(`${value}T12:00:00Z`) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return DATE_SHORT_FMT.format(d).replace(".", "");
}

/** Números con separador de miles colombiano, sin decimales inútiles. */
export function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const hasDecimals = value % 1 !== 0;
  return new Intl.NumberFormat("es-CO", {
    minimumFractionDigits: 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(value);
}

/** Porcentaje entero para lectura rápida en tabla. */
export function formatPercent(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${Math.round(value)}%`;
}

/** Trimestre calendario de una fecha. */
export function quarterOf(date: Date = new Date()): { year: number; quarter: 1 | 2 | 3 | 4 } {
  return {
    year: date.getFullYear(),
    quarter: (Math.floor(date.getMonth() / 3) + 1) as 1 | 2 | 3 | 4,
  };
}

export function quarterLabel(year: number, quarter: number) {
  return `Q${quarter} ${year}`;
}
