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

  if (areas.length === 0) {
    return (
      <>
        <div className="bg-layer px-6 pb-4 pt-5">
          <h1 className="text-[28px] font-normal leading-tight">Áreas y escuelas</h1>
        </div>
        <Cell className="text-sm text-tx-2">No hay áreas con indicadores registrados.</Cell>
      </>
    );
  }

  // Sin selección explícita se abre la que peor va: es la que pide decisión.
  const porDefecto = [...areas].sort(
    (a, b) => (a.averagePercent ?? 999) - (b.averagePercent ?? 999),
  )[0];
  const seleccionada = areas.find((a) => a.id === pedida)?.id ?? porDefecto.id;

  const detail = await getAreaDetail(profile, seleccionada);

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <div className="text-xs text-tx-2">Seguimiento</div>
        <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Áreas y escuelas</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
          Qué mide cada dirección y escuela, cómo va, y qué escribió en cada entrega.
        </p>
      </div>

      <div className="grid min-h-[520px] grid-cols-1 lg:grid-cols-[330px_minmax(0,1fr)]">
        <AreaList areas={areas} selectedId={seleccionada} />
        {detail ? (
          <AreaDetailView detail={detail} />
        ) : (
          <Cell className="text-sm text-tx-2">No se pudo cargar el área.</Cell>
        )}
      </div>
    </>
  );
}
