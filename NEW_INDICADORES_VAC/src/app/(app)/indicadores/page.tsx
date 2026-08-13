import Link from "next/link";
import { Lock, Plus } from "lucide-react";

import { requireMember } from "@/server/auth/guards";
import { listIndicators } from "@/server/repositories/indicators";
import { listProposals } from "@/server/repositories/proposals";
import { loadHistories } from "@/server/repositories/areas";
import { getOpenPeriod, daysUntilClose } from "@/server/repositories/periods";
import { Workbench, type WorkbenchIndicator } from "@/components/indicadores/workbench";
import { statusKeyOf } from "@/lib/status";
import { createSupabaseServerClient } from "@/server/supabase/server";

export const metadata = { title: "Gestión de indicadores" };

export default async function IndicadoresPage() {
  const profile = await requireMember();
  const esAdmin = profile.role === "admin";

  const [period, indicadores, propuestas] = await Promise.all([
    getOpenPeriod(),
    listIndicators(profile, {}),
    listProposals(profile),
  ]);

  // El estado de aprobación no viaja en `listIndicators`; se pide aparte
  // para los que cuelgan de un objetivo, que son los únicos que lo tienen.
  const idsAporte = indicadores.filter((i) => i.legacySource === "contribution").map((i) => i.id);
  const idsPropios = indicadores.filter((i) => i.legacySource === "own").map((i) => i.id);

  const supabase = await createSupabaseServerClient();
  const [{ data: estados }, historias] = await Promise.all([
    idsAporte.length
      ? supabase.from("area_contributions").select("id,estado").in("id", idsAporte)
      : Promise.resolve({ data: [] }),
    loadHistories(idsAporte, idsPropios),
  ]);

  const estadoPorId = new Map(
    ((estados ?? []) as { id: string; estado: string | null }[]).map((r) => [
      r.id,
      r.estado ?? "activo",
    ]),
  );

  const filas: WorkbenchIndicator[] = indicadores.map((i) => {
    const history = historias.get(`${i.legacySource}-${i.id}`) ?? [];
    const delPeriodo = period
      ? history.find(
          (r) => r.period?.year === period.year && r.period?.quarter === period.quarter,
        )
      : undefined;

    return {
      id: i.id,
      source: i.legacySource,
      name: i.name,
      areaId: i.area?.id ?? "",
      areaName: i.area?.name ?? "—",
      objectiveShort: i.objectiveTitle,
      target: i.target,
      targetDescription: i.targetDescription,
      value: i.latest?.value ?? null,
      percent: i.latest ? Math.round(i.latest.percent) : null,
      status: statusKeyOf(i.latest?.status),
      lastPeriodLabel: i.latest?.period?.label ?? null,
      files: i.latest?.evidence.filter((e) => e.kind === "file").length ?? 0,
      links: i.latest?.evidence.filter((e) => e.kind === "link").length ?? 0,
      estado: i.legacySource === "contribution" ? (estadoPorId.get(i.id) ?? "activo") : "activo",
      history,
      currentReport: delPeriodo
        ? { currentValue: delPeriodo.value, percent: delPeriodo.percent }
        : null,
    };
  });

  const pendientes = period
    ? filas.filter(
        (i) => !i.history.some((r) => r.period?.year === period.year && r.period?.quarter === period.quarter),
      ).length
    : 0;
  const dias = period ? daysUntilClose(period) : null;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 bg-layer px-6 pb-4 pt-5">
        <div>
          <div className="text-xs text-tx-2">
            {esAdmin ? "Todas las áreas" : (profile.primaryArea?.name ?? "Mis áreas")}
          </div>
          <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Gestión de indicadores</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/indicadores/propuestas"
            className="inline-flex h-10 items-center gap-2 border border-border-strong px-4 text-sm hover:bg-layer-hover"
          >
            {esAdmin ? "Propuestas por revisar" : "Mis propuestas"}
            {propuestas.length > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-xl bg-amarillo px-1.5 text-[11px] font-semibold text-azul">
                {propuestas.length}
              </span>
            ) : null}
          </Link>
          <Link
            href="/indicadores/nuevo"
            className="inline-flex h-10 items-center gap-2 bg-azul px-4 text-sm text-white hover:bg-azul-claro"
          >
            <Plus className="size-4" aria-hidden="true" />
            Proponer indicador
          </Link>
        </div>
      </div>

      {period ? (
        <div className="border-b border-border bg-azul-wash px-6 py-3 text-[13px] text-azul">
          Trimestre abierto: <b className="font-semibold">{period.label}</b>
          {dias !== null && dias >= 0 ? (
            <>
              {" "}
              · cierra en <b className="font-semibold">{dias}</b> {dias === 1 ? "día" : "días"}
            </>
          ) : null}
          {pendientes > 0 ? (
            <>
              {" "}
              · faltan <b className="font-semibold">{pendientes}</b> por reportar
            </>
          ) : (
            <>
              {" "}
              · <b className="font-semibold">sin pendientes</b>
            </>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2 border-b border-border bg-none-bg px-6 py-3 text-[13px] text-tx-2">
          <Lock className="size-3.5" aria-hidden="true" />
          No hay ningún trimestre abierto. Un administrador debe abrirlo antes de que las áreas
          puedan registrar avance.
        </div>
      )}

      <Workbench
        indicators={filas}
        periodId={period?.id ?? null}
        periodLabel={period?.label ?? null}
        isAdmin={esAdmin}
        scopeLabel={profile.primaryArea?.name ?? "tus áreas"}
      />
    </>
  );
}
