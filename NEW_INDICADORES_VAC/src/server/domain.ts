/**
 * MODELO DE DOMINIO — tres conceptos, ninguna dependencia de la base.
 *
 *   OBJETIVO          Meta institucional. Tiene responsable y año.
 *     └── INDICADOR   Lo que se mide. Pertenece a un área.
 *                     Si `objectiveId` es null, es un indicador propio
 *                     del área. Ese campo opcional reemplaza por completo
 *                     la vieja separación entre "aporte" e "indicador propio".
 *           └── REPORTE   Lo que se registra cada trimestre.
 *                         Uno por indicador por periodo.
 *
 * Los repositorios devuelven estas formas. Hoy las construyen adaptando el
 * esquema anterior; mañana las construirán desde el esquema nuevo en Azure
 * SQL. La interfaz no se entera del cambio.
 */

import type { TrafficLight } from "@/lib/status";
import type { Period } from "@/lib/period";

export type Role = "pending" | "member" | "admin";
export type AreaType = "direccion" | "escuela" | "otro";

export type Area = {
  id: string;
  name: string;
  type: AreaType;
  active: boolean;
};

export type Person = {
  id: string;
  name: string;
  email: string | null;
};

export type Profile = {
  id: string;
  fullName: string | null;
  email: string | null;
  role: Role;
  areas: Area[];
  primaryArea: Area | null;
};

/* ------------------------------ OBJETIVO ------------------------------ */

export type Objective = {
  id: string;
  year: number;
  /** Enunciado del objetivo institucional. */
  title: string;
  /** Cómo se mide a nivel institucional. */
  measure: string;
  /** Área o instancia responsable, como texto libre. */
  responsibleText: string;
  targets: { value: number | null; description: string | null }[];
  /**
   * Cuántos indicadores cuelgan de este objetivo y cómo van.
   * Se llena solo cuando la consulta lo pide.
   */
  rollup?: ObjectiveRollup;
};

export type ObjectiveRollup = {
  indicatorCount: number;
  areaCount: number;
  reported: number;
  ok: number;
  warn: number;
  danger: number;
  missing: number;
  /** Promedio de avance de los indicadores con reporte. */
  averagePercent: number | null;
  /** Un objetivo está completo solo si TODOS sus indicadores están en verde. */
  isComplete: boolean;
  status: TrafficLight | null;
};

/* ----------------------------- INDICADOR ------------------------------ */

/** Qué se está contando. Hoy no existe en la base; queda para el esquema nuevo. */
export type Unit = "numero" | "porcentaje" | "moneda" | null;

export type Indicator = {
  id: string;
  /** Nombre del indicador: qué se mide. */
  name: string;
  /** Contexto o propósito. Antes se llamaba "reto del área". */
  description: string | null;
  area: Area | null;
  /** null = indicador propio del área, sin objetivo institucional. */
  objectiveId: string | null;
  /** Título del objetivo, cuando la consulta lo trae resuelto. */
  objectiveTitle: string | null;
  year: number;
  target: number | null;
  targetDescription: string | null;
  unit: Unit;
  /**
   * Responsable del indicador. Aún no existe en el esquema actual, así que
   * hoy siempre llega en null; la interfaz lo muestra como «sin asignar».
   * Se puebla cuando el esquema se unifique.
   */
  owner: Person | null;
  /** Último reporte registrado, si hay alguno. */
  latest: Report | null;

  /**
   * De qué tabla vino. Artefacto temporal del adaptador: hoy los
   * indicadores viven en dos tablas distintas y hay que saber a cuál
   * escribir de vuelta. Desaparece cuando el esquema se unifique.
   */
  legacySource: "contribution" | "own";
};

/* ------------------------------ REPORTE ------------------------------- */

export type Evidence =
  | { kind: "file"; path: string; name: string }
  | { kind: "link"; url: string; label: string };

export type Report = {
  id: string;
  indicatorId: string;
  /** Trimestre al que corresponde. Hoy se deriva de la fecha del reporte. */
  period: Period | null;
  date: string | null;
  value: number | null;
  percent: number;
  status: TrafficLight;
  comment: string | null;
  evidence: Evidence[];
};

/** Una serie del mismo indicador a través de varios trimestres. */
export type IndicatorSeries = {
  indicatorId: string;
  points: { period: Period; percent: number; status: TrafficLight; value: number | null }[];
};
