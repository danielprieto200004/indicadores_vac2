import { TriangleAlert } from "lucide-react";

import { requireAdmin } from "@/server/auth/guards";
import { listObjectivesForEdit } from "@/server/repositories/editing";
import { ObjectiveEditor } from "@/components/objetivos/objective-editor";
import { Cell, Grid, SectionBar } from "@/components/ui/bits";

export const metadata = { title: "Objetivos macro" };

export default async function ObjetivosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const pedido = typeof sp.anio === "string" ? Number(sp.anio) : NaN;
  const year = Number.isFinite(pedido) ? pedido : new Date().getFullYear();

  const objetivos = await listObjectivesForEdit(year);
  const sinNombreCorto = objetivos.filter((o) => !o.shortName).length;

  return (
    <>
      <div className="bg-layer px-6 pb-4 pt-5">
        <div className="text-xs text-tx-2">Gestión</div>
        <h1 className="mt-1.5 text-[28px] font-normal leading-tight">Objetivos macro {year}</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-tx-2">
          El enunciado, la forma de medición y las metas del plan de desarrollo. Cambiar algo aquí
          se refleja en el tablero y en el reporte.
        </p>
      </div>

      {/*
        Mientras `nombre_corto` esté vacío, la aplicación adivina el nombre
        con un mapa de expresiones regulares escrito a mano. Funciona con los
        cinco objetivos actuales y se rompe con el sexto. Por eso el aviso es
        una tarea concreta y no una nota al pie.
      */}
      {sinNombreCorto > 0 ? (
        <div className="flex items-start gap-3 border-b border-border bg-warn-bg px-6 py-3.5 text-[13px] text-warn-tx">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <b className="font-semibold">
              {sinNombreCorto} {sinNombreCorto === 1 ? "objetivo no tiene" : "objetivos no tienen"}{" "}
              nombre corto.
            </b>{" "}
            Mientras falten, la plataforma los adivina recortando el enunciado. Escribirlos aquí
            mejora el tablero y el reporte de inmediato — son dos a cuatro palabras cada uno.
          </div>
        </div>
      ) : null}

      <SectionBar title="Objetivos" hint={`${objetivos.length}`} />

      {objetivos.length === 0 ? (
        <Cell className="text-sm text-tx-2">
          {year} no tiene objetivos macro registrados.
        </Cell>
      ) : (
        <Grid className="grid-cols-1">
          {objetivos.map((o, i) => (
            <ObjectiveEditor key={o.id} objective={o} index={i} />
          ))}
        </Grid>
      )}

      <div className="px-6 py-8 text-xs text-tx-3">
        Un objetivo con indicadores asignados no se puede eliminar: al borrarlo se irían también
        todos sus reportes y evidencias. Primero hay que mover o retirar sus indicadores.
      </div>
    </>
  );
}
