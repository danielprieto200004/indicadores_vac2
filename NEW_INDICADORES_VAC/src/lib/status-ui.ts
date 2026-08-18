/**
 * PRESENTACIÓN DEL SEMÁFORO.
 *
 * `lib/status.ts` guarda la REGLA (los umbrales); esto guarda cómo se ve.
 * Están separados a propósito: la regla es negocio y no cambia por gusto;
 * los colores son diseño y pueden cambiar con el manual de identidad.
 *
 * El color nunca va solo: cada estado tiene ícono y etiqueta.
 */

import { CircleCheck, CircleDashed, OctagonX, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { StatusKey, TrafficLight } from "@/lib/status";

export type StatusStyle = {
  key: StatusKey;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Color sólido para barras y marcas. */
  solid: string;
  /** Fondo tenue para etiquetas. */
  bg: string;
  /** Texto legible sobre fondo claro. */
  fg: string;
};

export const STATUS_UI: Record<StatusKey, StatusStyle> = {
  verde: {
    key: "verde",
    label: "Van bien",
    hint: "80% o más de su meta",
    icon: CircleCheck,
    solid: "var(--ok)",
    bg: "var(--ok-bg)",
    fg: "var(--ok-tx)",
  },
  naranja: {
    key: "naranja",
    label: "En desarrollo",
    hint: "entre 40% y 79%",
    icon: TriangleAlert,
    solid: "var(--warn)",
    bg: "var(--warn-bg)",
    fg: "var(--warn-tx)",
  },
  rojo: {
    key: "rojo",
    label: "Requieren atención",
    hint: "por debajo del 40%",
    icon: OctagonX,
    solid: "var(--danger)",
    bg: "var(--danger-bg)",
    fg: "var(--danger-tx)",
  },
  sin_dato: {
    key: "sin_dato",
    label: "Sin reportar",
    hint: "no registró avance este periodo",
    icon: CircleDashed,
    solid: "var(--none)",
    bg: "var(--none-bg)",
    fg: "var(--tx-2)",
  },
};

export function styleOf(t: TrafficLight | null | undefined): StatusStyle {
  return STATUS_UI[t ?? "sin_dato"];
}

/** Orden en que se muestran los cuatro estados. */
export const STATUS_ORDER: StatusKey[] = ["verde", "naranja", "rojo", "sin_dato"];

/** Color según un porcentaje, aplicando los mismos umbrales. */
export function colorForPercent(p: number | null): string {
  if (p === null) return "var(--none)";
  if (p >= 80) return "var(--ok)";
  if (p >= 40) return "var(--warn)";
  return "var(--danger)";
}

export function textColorForPercent(p: number | null): string {
  if (p === null) return "var(--tx-3)";
  if (p >= 80) return "var(--ok-tx)";
  if (p >= 40) return "var(--warn-tx)";
  return "var(--danger-tx)";
}
