/**
 * TIPOS Y CÁLCULO PURO DEL CIERRE DE AÑO.
 *
 * Vive aparte del repositorio a propósito. El asistente de cierre es un
 * componente de cliente y necesita `previewInherit` para actualizar el
 * resumen mientras el administrador marca casillas, sin ir al servidor en
 * cada clic.
 *
 * Si esa función viviera en `server/repositories/year-close.ts`, importarla
 * arrastraría al paquete del navegador todo ese módulo —y con él
 * `next/headers` y el cliente de Supabase—, lo que hace fallar la
 * compilación. Un `import type` se borra al compilar; un valor no.
 */

export type YearStatus = "abierto" | "cerrado" | "sin_registro";

export type YearObjective = {
  id: string;
  index: number;
  shortName: string;
  title: string;
  indicators: number;
  areas: number;
};

export type YearStats = {
  year: number;
  status: YearStatus;
  total: number;
  reports: number;
  averagePercent: number | null;
  missing: number;
  ownIndicators: number;
  objectives: YearObjective[];
  areaCount: number;
};

export type InheritPreview = {
  objectives: number;
  assignments: number;
  ownIndicators: number;
  total: number;
};

/** Cuánto se va a crear, según lo que el administrador haya marcado. */
export function previewInherit(
  stats: YearStats,
  objectiveIds: string[],
  includeOwn: boolean,
): InheritPreview {
  const elegidos = stats.objectives.filter((o) => objectiveIds.includes(o.id));
  const asignaciones = elegidos.reduce((s, o) => s + o.indicators, 0);
  const propios = includeOwn ? stats.ownIndicators : 0;

  return {
    objectives: elegidos.length,
    assignments: asignaciones,
    ownIndicators: propios,
    total: elegidos.length + asignaciones + propios,
  };
}
