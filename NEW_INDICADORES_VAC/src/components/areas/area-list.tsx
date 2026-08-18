"use client";

import { useRouter, useSearchParams } from "next/navigation";

import type { AreaSummary } from "@/server/repositories/areas";
import { colorForPercent } from "@/lib/status-ui";

/**
 * Lista maestra de áreas.
 *
 * La selección vive en la URL y no en estado del componente: así se puede
 * enviar por chat el enlace del área que uno quiere que el otro mire.
 *
 * Cada renglón lleva su barra y su porcentaje. Una lista de once nombres sin
 * cifras obligaría a entrar a cada una para saber cuál está peor, que es
 * justo lo que uno viene a averiguar.
 */
export function AreaList({
  areas,
  selectedId,
}: {
  areas: AreaSummary[];
  selectedId: string;
}) {
  const router = useRouter();
  const params = useSearchParams();

  function elegir(id: string) {
    const next = new URLSearchParams(params.toString());
    next.set("area", id);
    router.push(`/areas?${next}`, { scroll: false });
  }

  return (
    <div
      role="tablist"
      aria-label="Áreas y escuelas"
      className="max-h-[78vh] overflow-y-auto border-b border-border bg-layer lg:border-b-0 lg:border-r"
    >
      {areas.map((a) => {
        const on = a.id === selectedId;
        return (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => elegir(a.id)}
            className={`block w-full border-b border-l-[3px] border-border p-[12px_16px] text-left ${
              on ? "border-l-azul bg-azul-wash" : "border-l-transparent hover:bg-layer-hover"
            }`}
          >
            <div className="text-[13.5px] font-medium leading-[1.3]">{a.name}</div>
            <div className="mt-[3px] flex gap-2 text-[11.5px] text-tx-3">
              <span>{a.total} indicadores</span>
              {a.missing > 0 ? (
                <span className="text-warn-tx">{a.missing} sin reportar</span>
              ) : null}
              <span className="ml-auto tabular-nums">
                {a.averagePercent === null ? "—" : `${a.averagePercent}%`}
              </span>
            </div>
            <div className="mt-[7px] h-1.5 bg-border">
              <div
                className="h-full"
                style={{
                  width: `${a.averagePercent ?? 0}%`,
                  background: colorForPercent(a.averagePercent),
                }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}
