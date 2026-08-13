import { notFound } from "next/navigation";

import { requireMember } from "@/server/auth/guards";
import { listAreaSummaries, getAreaDetail } from "@/server/repositories/areas";
import { AreaList } from "@/components/areas/area-list";
import { AreaDetailView } from "@/components/areas/area-detail";
import { Cell } from "@/components/ui/bits";

export const metadata = { title: "Áreas y escuelas" };

export default async function AreasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireMember();
  const sp = await searchParams;
  const pedida = typeof sp.area === "string" ? sp.area : undefined;

  const areas = await listAreaSummaries(profile);
  const esAdmin = profile.role === "admin";

  if (areas.length === 0) {
    return (
      <>
        <div className="bg-layer px-6 pb-4 pt-5">
          <h1 className="text-[28px] font-normal leading-tight">
            {esAdmin ? "Áreas y escuelas" : "Mi área"}
          </h1>
        </div>
        <Cell className="text-sm text-tx-2">
          {esAdmin
            ? "No hay áreas con indicadores registrados."
            : "No tienes un área asignada. Un administrador debe asignártela para que veas tus indicadores."}
        </Cell>
      </>
    );
  }

  /*
    Cuál se abre por defecto depende de para qué sirve la pantalla a cada uno:
    un administrador viene a encontrar dónde hay problema, así que abre en la
    que peor va; un miembro viene a ver lo suyo, y aterrizar en un área ajena
    lo obligaría a buscarse en la lista.
  */
  const porDefecto = esAdmin
    ? [...areas].sort((a, b) => (a.averagePercent ?? 999) - (b.averagePercent ?? 999))[0]
    : (areas.find((a) => a.id === profile.primaryArea?.id) ?? areas[0]);

  const seleccionada = areas.find((a) => a.id === pedida)?.id ?? porDefecto.id;
  const detail = await getAreaDetail(profile, seleccionada);
  if (!detail) notFound();

  // La lista maestra solo aparece cuando hay algo que elegir. Con una sola
  // área sería una columna de 330px ocupada por un único botón.
  const mostrarLista = areas.length > 1;

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <div className="text-xs text-tx-2">Seguimiento</div>
        <h1 className="mt-1.5 text-[28px] font-normal leading-tight">
          {esAdmin ? "Áreas y escuelas" : areas.length > 1 ? "Mis áreas" : detail.summary.name}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
          {esAdmin
            ? "Qué mide cada dirección y escuela, cómo va, y qué escribió en cada entrega."
            : "Tus indicadores con el detalle de cada entrega: la cifra, la observación y la evidencia."}
        </p>
      </div>

      {mostrarLista ? (
        <div className="grid min-h-[520px] grid-cols-1 lg:grid-cols-[330px_minmax(0,1fr)]">
          <AreaList areas={areas} selectedId={seleccionada} />
          <AreaDetailView detail={detail} hideHeader={false} />
        </div>
      ) : (
        <AreaDetailView detail={detail} hideHeader />
      )}
    </>
  );
}
