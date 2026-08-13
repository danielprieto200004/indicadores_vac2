import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { requireMember } from "@/server/auth/guards";
import { listObjectiveOptions } from "@/server/repositories/proposals";
import { listAreasForProfile } from "@/server/repositories/areas";
import { ProposeForm } from "@/components/indicadores/propose-form";
import { Cell } from "@/components/ui/bits";

export const metadata = { title: "Proponer indicador" };

export default async function NuevoIndicadorPage() {
  const profile = await requireMember();
  const year = new Date().getFullYear();

  const [objectives, areas] = await Promise.all([
    listObjectiveOptions(year),
    listAreasForProfile(profile),
  ]);

  if (areas.length === 0) {
    return (
      <>
        <div className="bg-layer px-6 pb-4 pt-5">
          <h1 className="text-[28px] font-normal leading-tight">Proponer indicador</h1>
        </div>
        <Cell className="text-sm text-tx-2">
          No tienes ningún área asignada, así que no hay a nombre de quién proponer. Un
          administrador debe asignarte un área primero.
        </Cell>
      </>
    );
  }

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <Link
          href="/indicadores"
          className="inline-flex items-center gap-1.5 text-xs text-azul-claro hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Gestión de indicadores
        </Link>
        <h1 className="mt-2 text-[28px] font-normal leading-tight">Proponer indicador</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
          Un indicador nuevo para {year}. Si aporta a un objetivo macro pasa por revisión; si es
          propio de tu área, queda activo de inmediato.
        </p>
      </div>

      <ProposeForm
        areas={areas.map((a) => ({ id: a.id, name: a.name }))}
        objectives={objectives}
        year={year}
      />
    </>
  );
}
