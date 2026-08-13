import { Lock } from "lucide-react";

import { requireAdmin } from "@/server/auth/guards";
import { getYearStats } from "@/server/repositories/year-close";
import { CloseWizard } from "@/components/cierre/close-wizard";
import { Cell } from "@/components/ui/bits";

export const metadata = { title: "Cierre de año" };

export default async function CierrePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const profile = await requireAdmin();
  const sp = await searchParams;

  const pedido = typeof sp.anio === "string" ? Number(sp.anio) : NaN;
  const year = Number.isFinite(pedido) ? pedido : new Date().getFullYear();
  const toYear = year + 1;

  const stats = await getYearStats(profile, year);

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <div className="text-xs text-tx-2">Gestión</div>
        <h1 className="mt-1.5 text-[28px] font-normal leading-tight">
          Cierre de {year} y apertura de {toYear}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
          Se hereda la estructura —objetivos, asignaciones y, si quieres, las metas—. Nunca los
          resultados: el año nuevo arranca en cero.
        </p>
      </div>

      {stats.status === "cerrado" ? (
        <Cell className="flex items-start gap-3 border-t border-border text-sm text-tx-2">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            El año {year} ya está cerrado: nadie puede reportar sobre él. Si necesitas revisar otro
            año, agrega <code className="bg-layer-2 px-1">?anio={year - 1}</code> a la dirección.
          </div>
        </Cell>
      ) : stats.total === 0 ? (
        <Cell className="text-sm text-tx-2">
          {year} no tiene indicadores registrados, así que no hay nada que cerrar ni que heredar.
        </Cell>
      ) : (
        <CloseWizard stats={stats} toYear={toYear} />
      )}
    </>
  );
}
