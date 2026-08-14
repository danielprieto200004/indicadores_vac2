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

/**
 * Convierte a Date lo que llega de la base, que viene en dos formas.
 *
 * Una fecha SUELTA ("2026-03-31") la interpreta JavaScript como medianoche
 * UTC, que en Bogotá —cinco horas atrás— cae el 30 de marzo: la fecha se
 * muestra un día antes. Por eso se le fija el mediodía, lo bastante lejos de
 * los bordes para que ningún huso la corra de día.
 *
 * Una MARCA DE TIEMPO completa ("2026-01-30T15:46:42.132489+00:00") ya trae
 * su huso y no hay que tocarla. Añadirle la hora produce un texto inválido
 * y la fecha desaparece — que es lo que pasaba con «Registrado —» en la
 * pantalla de usuarios.
 */
function aFecha(value: string | Date): Date {
  if (typeof value !== "string") return value;
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
  return new Date(soloFecha ? `${value}T12:00:00Z` : value);
}

/** "15 jul 2026" */
export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const d = aFecha(value);
  if (Number.isNaN(d.getTime())) return "—";
  return DATE_FMT.format(d).replace(".", "");
}

/** "15 jul" — para tablas densas */
export function formatDateShort(value: string | Date | null | undefined) {
  if (!value) return "—";
  const d = aFecha(value);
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
