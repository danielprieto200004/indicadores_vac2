import Link from "next/link";
import { ArrowLeft, CircleCheck } from "lucide-react";

import { requireMember } from "@/server/auth/guards";
import { listProposals } from "@/server/repositories/proposals";
import { ProposalCard } from "@/components/indicadores/proposal-card";
import { Cell, Grid, SectionBar } from "@/components/ui/bits";

export const metadata = { title: "Propuestas" };

export default async function PropuestasPage() {
  const profile = await requireMember();
  const propuestas = await listProposals(profile);
  const esAdmin = profile.role === "admin";

  const esperando = propuestas.filter((p) => p.estado === "propuesto");
  const devueltas = propuestas.filter((p) => p.estado === "devuelto");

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
        <h1 className="mt-2 text-[28px] font-normal leading-tight">
          {esAdmin ? "Propuestas por revisar" : "Mis propuestas"}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
          {esAdmin
            ? "Un indicador nuevo en un objetivo macro cambia el promedio del objetivo. Por eso pasa por aquí antes de contar."
            : "Los indicadores que enviaste a revisión. Mientras estén aquí no se puede reportar avance sobre ellos."}
        </p>
      </div>

      {propuestas.length === 0 ? (
        <Cell className="flex items-center gap-3 py-10 text-sm text-tx-2">
          <CircleCheck className="size-5 shrink-0 text-ok" aria-hidden="true" />
          {esAdmin
            ? "No hay propuestas pendientes."
            : "No tienes propuestas en revisión. Todos tus indicadores están activos."}
        </Cell>
      ) : (
        <>
          {esperando.length > 0 ? (
            <>
              <SectionBar title="Esperando revisión" hint={`${esperando.length}`} />
              <Grid className="grid-cols-1">
                {esperando.map((p) => (
                  <ProposalCard key={p.id} proposal={p} canReview={esAdmin} />
                ))}
              </Grid>
            </>
          ) : null}

          {devueltas.length > 0 ? (
            <>
              <SectionBar
                title="Devueltas para ajustes"
                hint={`${devueltas.length}`}
              />
              <Grid className="grid-cols-1">
                {devueltas.map((p) => (
                  <ProposalCard key={p.id} proposal={p} canReview={esAdmin} />
                ))}
              </Grid>
            </>
          ) : null}
        </>
      )}
    </>
  );
}
