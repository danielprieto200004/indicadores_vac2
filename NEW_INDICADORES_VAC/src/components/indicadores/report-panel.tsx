"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

import { ReportForm } from "@/components/indicadores/report-form";
import { ReportHistory } from "@/components/indicadores/report-history";
import { EditTab } from "@/components/indicadores/edit-tab";
import type { WorkbenchIndicator } from "@/components/indicadores/workbench";

/**
 * Panel lateral de reporte.
 *
 * Entra desde la derecha y deja la lista detrás con su filtro y su posición
 * intactos: se reporta uno, se cierra, se sigue con el siguiente.
 *
 * Dos pestañas y no una sola pantalla larga: el formulario cabe sin
 * desplazarse, y quien quiera ver qué se escribió el trimestre pasado lo
 * tiene a un clic. El historial NO va debajo del formulario porque con
 * cuatro entregas empujaría el botón de guardar fuera de la vista.
 */
export function ReportPanel({
  indicator,
  periodId,
  periodLabel,
  isAdmin,
  onClose,
}: {
  indicator: WorkbenchIndicator;
  periodId: string;
  periodLabel: string;
  isAdmin: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"nuevo" | "historial" | "editar">("nuevo");

  // Escape cierra, y el fondo no se desplaza mientras el panel está abierto.
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", alTeclear);
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", alTeclear);
      document.body.style.overflow = previo;
    };
  }, [onClose]);

  return (
    <>
      <div
        className="fixed inset-0 z-[80] bg-black/45"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-panel"
        className="fixed inset-y-0 right-0 z-[90] flex w-[min(560px,100vw)] flex-col bg-layer shadow-[-4px_0_20px_rgba(0,0,0,.2)]"
      >
        <header className="flex items-start justify-between gap-3.5 border-b border-border p-[18px_22px]">
          <div className="min-w-0">
            <div className="text-xs tracking-[.32px] text-tx-3">
              {indicator.objectiveShort ?? "Indicador propio"} · {indicator.areaName}
            </div>
            <h3 id="titulo-panel" className="mt-1 text-[18px] font-normal leading-[1.3]">
              {indicator.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="shrink-0 p-1 text-tx-2 hover:text-tx"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        <div className="flex border-b border-border">
          {(
            [
              ["nuevo", indicator.currentReport ? "Actualizar" : "Reportar"],
              ["historial", `Historial (${indicator.history.length})`],
              ["editar", "Corregir"],
            ] as const
          ).map(([k, etiqueta]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`h-11 flex-1 border-b-2 text-[13.5px] ${
                tab === k
                  ? "border-azul font-semibold text-azul"
                  : "border-transparent text-tx-2 hover:bg-layer-hover"
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto">
          {tab === "nuevo" ? (
            <ReportForm
              indicatorId={indicator.id}
              source={indicator.source}
              areaId={indicator.areaId}
              periodId={periodId}
              periodLabel={periodLabel}
              target={indicator.target}
              targetDescription={indicator.targetDescription}
              existing={indicator.currentReport}
              onSaved={onClose}
            />
          ) : tab === "historial" ? (
            <ReportHistory reports={indicator.history} />
          ) : (
            <EditTab indicator={indicator} isAdmin={isAdmin} onDone={onClose} />
          )}
        </div>
      </aside>
    </>
  );
}
