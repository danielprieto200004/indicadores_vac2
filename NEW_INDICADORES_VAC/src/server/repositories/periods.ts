/**
 * REPOSITORIO DE PERIODOS.
 *
 * Hasta la migración 014 el trimestre se DEDUCÍA de la fecha del reporte
 * (`lib/period.ts`). Ahora `report_periods` existe de verdad, con estado
 * abierto/cerrado, y es la fuente de autoridad: un área puede reportar en el
 * trimestre abierto y en ninguno más.
 *
 * `lib/period.ts` sigue sirviendo para dar formato y para ordenar; lo que ya
 * no hace es decidir en qué periodo cae un reporte. Eso lo dice la base.
 */

import { createSupabaseServerClient } from "@/server/supabase/server";
import type { Quarter } from "@/lib/period";

export type PeriodStatus = "planned" | "open" | "closed";

export type ReportPeriod = {
  id: string;
  year: number;
  quarter: Quarter;
  label: string;
  start: string;
  end: string;
  status: PeriodStatus;
  /** Fecha límite para reportar, si está definida. */
  closesAt: string | null;
};

type Row = {
  id: string;
  year: number;
  quarter: number;
  period_start: string;
  period_end: string;
  status: PeriodStatus;
  closes_at: string | null;
};

function toPeriod(r: Row): ReportPeriod {
  return {
    id: r.id,
    year: r.year,
    quarter: r.quarter as Quarter,
    label: `Q${r.quarter} ${r.year}`,
    start: r.period_start,
    end: r.period_end,
    status: r.status,
    closesAt: r.closes_at,
  };
}

const COLS = "id,year,quarter,period_start,period_end,status,closes_at";

export async function listPeriods(year?: number): Promise<ReportPeriod[]> {
  const supabase = await createSupabaseServerClient();
  let q = supabase.from("report_periods").select(COLS);
  if (year) q = q.eq("year", year);

  const { data, error } = await q
    .order("year", { ascending: false })
    .order("quarter", { ascending: false });

  if (error) throw new Error(`Periodos: ${error.message}`);
  return (data ?? []).map((r) => toPeriod(r as Row));
}

/**
 * El trimestre en el que se puede reportar ahora mismo.
 *
 * Devuelve null si no hay ninguno abierto — caso real: entre el cierre de un
 * trimestre y la apertura del siguiente. La interfaz debe decirlo, no fingir
 * que se puede reportar y fallar al guardar.
 */
export async function getOpenPeriod(): Promise<ReportPeriod | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("report_periods")
    .select(COLS)
    .eq("status", "open")
    .order("year", { ascending: false })
    .order("quarter", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Periodo abierto: ${error.message}`);
  return data ? toPeriod(data as Row) : null;
}

export async function getPeriod(id: string): Promise<ReportPeriod | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("report_periods")
    .select(COLS)
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Periodo: ${error.message}`);
  return data ? toPeriod(data as Row) : null;
}

/** Días que faltan para el cierre. Negativo si ya pasó. */
export function daysUntilClose(p: ReportPeriod, now: Date = new Date()): number | null {
  const limite = p.closesAt ?? `${p.end}T23:59:59Z`;
  const ms = new Date(limite).getTime() - now.getTime();
  if (Number.isNaN(ms)) return null;
  return Math.ceil(ms / 86_400_000);
}
