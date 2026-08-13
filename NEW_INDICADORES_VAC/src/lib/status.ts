/**
 * REGLA DEL SEMÁFORO — lógica de negocio pura.
 *
 * Sin colores, sin íconos, sin clases: eso pertenece a la capa de diseño.
 * Aquí solo vive la regla, que es la que no puede cambiar por gusto.
 */

/** Valores persistidos en la base de datos. */
export type TrafficLight = "verde" | "naranja" | "rojo";

/** Estado de presentación: incluye "sin dato", que no existe en la BD. */
export type StatusKey = TrafficLight | "sin_dato";

/**
 * Umbrales del semáforo. Es la regla central del sistema y no estaba
 * documentada en ninguna parte de la plataforma anterior.
 */
export const THRESHOLDS = { ok: 80, warn: 40 } as const;

export function trafficLightFromPercent(percent: number): TrafficLight {
  if (percent >= THRESHOLDS.ok) return "verde";
  if (percent >= THRESHOLDS.warn) return "naranja";
  return "rojo";
}

/** Orden para listar: primero lo que necesita acción. */
export const STATUS_PRIORITY: Record<StatusKey, number> = {
  rojo: 0,
  sin_dato: 1,
  naranja: 2,
  verde: 3,
};

export function statusKeyOf(t: TrafficLight | null | undefined): StatusKey {
  return t ?? "sin_dato";
}

/**
 * Porcentaje de avance de un indicador.
 *
 * Si hay meta numérica el porcentaje se DERIVA de valor/meta y el usuario no
 * lo escribe. Si no hay meta, el usuario lo reporta a mano.
 */
export function computePercent(args: {
  meta: number | null;
  currentValue: number | null;
  manualPercent?: number | null;
}): number {
  const { meta, currentValue, manualPercent } = args;

  if (meta !== null && meta > 0) {
    if (currentValue === null) return 0;
    const ratio = Math.max(0, currentValue) / meta;
    return Math.min(100, Math.round(ratio * 10000) / 100);
  }

  return Math.min(100, Math.max(0, manualPercent ?? 0));
}
