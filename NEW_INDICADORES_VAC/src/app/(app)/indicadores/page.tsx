import Link from "next/link";
import { CircleDashed, Lock, Plus } from "lucide-react";

import { requireMember } from "@/server/auth/guards";
import { listIndicators } from "@/server/repositories/indicators";
import { listProposals } from "@/server/repositories/proposals";
import { getOpenPeriod, daysUntilClose } from "@/server/repositories/periods";
import { Cell, Grid, SectionBar } from "@/components/ui/bits";
import { IndicatorFilters } from "@/components/indicadores/filters";
import { IndicatorRow } from "@/components/indicadores/indicator-row";
import { STATUS_PRIORITY, statusKeyOf } from "@/lib/status";

export const metadata = { title: "Gestión de indicadores" };

export default async function IndicadoresPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireMember();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

  const areaFilter = one(sp.area);
  const q = (one(sp.q) ?? "").toLowerCase().trim();
  const soloPendientes = one(sp.pendientes) === "1";

  const [period, todos, propuestas] = await Promise.all([
    getOpenPeriod(),
    listIndicators(profile, areaFilter ? { areaIds: [areaFilter] } : {}),
    listProposals(profile),
  ]);

  // Reportado en el periodo abierto = el último reporte cae en ese trimestre.
  const reportadoEstePeriodo = (i: (typeof todos)[number]) =>
    period !== null &&
    i.latest?.period?.year === period.year &&
    i.latest?.period?.quarter === period.quarter;

  let lista = todos;
  if (q) {
    lista = lista.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        (i.description ?? "").toLowerCase().includes(q) ||
        (i.area?.name ?? "").toLowerCase().includes(q),
    );
  }
  if (soloPendientes) lista = lista.filter((i) => !reportadoEstePeriodo(i));

  // Primero lo que necesita acción: sin reportar en este periodo, luego por
  // severidad del semáforo. Un listado ordenado alfabéticamente obligaría a
  // leerlo entero para saber qué falta.
  lista = [...lista].sort((a, b) => {
    const pa = reportadoEstePeriodo(a) ? 1 : 0;
    const pb = reportadoEstePeriodo(b) ? 1 : 0;
    if (pa !== pb) return pa - pb;
    const sa = STATUS_PRIORITY[statusKeyOf(a.latest?.status)];
    const sb = STATUS_PRIORITY[statusKeyOf(b.latest?.status)];
    if (sa !== sb) return sa - sb;
    return a.name.localeCompare(b.name, "es");
  });

  const pendientes = todos.filter((i) => !reportadoEstePeriodo(i)).length;
  const dias = period ? daysUntilClose(period) : null;

  const areas = [...new Map(todos.filter((i) => i.area).map((i) => [i.area!.id, i.area!])).values()]
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 bg-layer px-6 pb-4 pt-5">
        <div>
          <div className="text-xs text-tx-2">
            {profile.role === "admin" ? "Todas las áreas" : profile.primaryArea?.name ?? "Mis áreas"}
          </div>
          <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Gestión de indicadores</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/*
            El contador va en el enlace y no en un aviso aparte: para un admin
            una propuesta sin revisar bloquea a un área que no puede reportar,
            así que tiene que verse sin buscarla.
          */}
          <Link
            href="/indicadores/propuestas"
            className="inline-flex h-10 items-center gap-2 border border-border-strong px-4 text-sm hover:bg-layer-hover"
          >
            {profile.role === "admin" ? "Propuestas por revisar" : "Mis propuestas"}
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

      {/* Estado del trimestre: lo primero que necesita saber quien entra a reportar. */}
      {period ? (
        <div className="border-b border-border bg-azul-wash px-6 py-3 text-[13px] text-azul">
          Trimestre abierto: <b className="font-semibold">{period.label}</b>
          {dias !== null && dias >= 0 ? (
            <> · cierra en <b className="font-semibold">{dias} {dias === 1 ? "día" : "días"}</b></>
          ) : null}
          {pendientes > 0 ? (
            <> · te faltan <b className="font-semibold">{pendientes}</b> por reportar</>
          ) : (
            <> · <b className="font-semibold">no tienes pendientes</b></>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2 border-b border-border bg-none-bg px-6 py-3 text-[13px] text-tx-2">
          <Lock className="size-3.5" aria-hidden="true" />
          No hay ningún trimestre abierto. Un administrador debe abrirlo antes de que las áreas
          puedan registrar avance.
        </div>
      )}

      <IndicatorFilters
        areas={areas.map((a) => ({ id: a.id, name: a.name }))}
        showAreas={profile.role === "admin" || areas.length > 1}
        total={todos.length}
        pendientes={pendientes}
      />

      <SectionBar
        title={soloPendientes ? "Pendientes por reportar" : "Indicadores"}
        hint={
          lista.length === todos.length
            ? `${todos.length} en total`
            : `${lista.length} de ${todos.length}`
        }
      />

      {lista.length === 0 ? (
        <Cell className="flex items-center gap-3 py-10 text-sm text-tx-2">
          <CircleDashed className="size-5" aria-hidden="true" />
          {q || soloPendientes
            ? "Ningún indicador coincide con el filtro."
            : "No tienes indicadores asignados. Un administrador debe asignártelos."}
        </Cell>
      ) : (
        <>
          {/*
            La lista tiene su propio scroll en vez de estirar la página.
            Con 118 indicadores, una página de scroll único deja los filtros
            y el estado del trimestre fuera de vista justo cuando hacen falta:
            hay que volver arriba para cambiar un filtro. Así el encabezado y
            los controles quedan siempre presentes.

            El alto se descuenta del viewport para que el borde inferior de la
            lista quede visible y se entienda que hay más contenido debajo.
          */}
          <div className="max-h-[calc(100vh-330px)] min-h-[340px] overflow-y-auto border-b border-border">
            <Grid className="grid-cols-1">
              {lista.map((i) => (
                <IndicatorRow
                  key={`${i.legacySource}-${i.id}`}
                  indicator={{
                    id: i.id,
                    source: i.legacySource,
                    name: i.name,
                    areaName: i.area?.name ?? null,
                    objectiveTitle: i.objectiveTitle,
                    target: i.target,
                    targetDescription: i.targetDescription,
                    percent: i.latest?.percent ?? null,
                    status: i.latest?.status ?? null,
                    lastPeriodLabel: i.latest?.period?.label ?? null,
                    evidenceCount: i.latest?.evidence.length ?? 0,
                  }}
                  reportado={reportadoEstePeriodo(i)}
                  periodoAbierto={period !== null}
                />
              ))}
            </Grid>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-layer px-6 py-2.5 text-xs text-tx-3">
            <span>
              Mostrando <b className="font-medium text-tx-2">{lista.length}</b>
              {lista.length !== todos.length ? ` de ${todos.length}` : ""} indicadores
            </span>
            <span>
              Un indicador sin objetivo macro es un{" "}
              <b className="font-medium text-tx-2">indicador propio</b> del área: se mide igual,
              pero no suma al avance institucional.
            </span>
          </div>
        </>
      )}
    </>
  );
}
