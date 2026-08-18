"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Check, Archive } from "lucide-react";

import {
  guardarIndicador,
  cambiarEstadoIndicador,
} from "@/app/(app)/indicadores/editar-actions";
import type { WorkbenchIndicator } from "@/components/indicadores/workbench";

/**
 * Corregir un indicador, dentro del mismo panel donde se reporta.
 *
 * Va aquí y no en una pantalla aparte porque el momento en que uno descubre
 * que la meta está mal escrita es justo cuando va a reportar contra ella.
 *
 * Retirar aparece solo para administradores y al final, separado por una
 * línea: es la única acción de este panel que cambia una cifra
 * institucional, y no debe quedar al lado del botón de guardar.
 */
export function EditTab({
  indicator,
  isAdmin,
  onDone,
}: {
  indicator: WorkbenchIndicator;
  isAdmin: boolean;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState(indicator.name);
  const [descripcion, setDescripcion] = useState("");
  const [target, setTarget] = useState(indicator.target?.toString() ?? "");
  const [targetDesc, setTargetDesc] = useState(indicator.targetDescription ?? "");
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [confirmarRetiro, setConfirmarRetiro] = useState(false);

  const campo =
    "mt-1.5 w-full border-0 border-b border-border-strong bg-layer-2 px-3 py-2 text-sm focus:border-azul focus:outline-none";

  function guardar() {
    setError(null);
    setGuardado(false);
    startTransition(async () => {
      const res = await guardarIndicador({
        id: indicator.id,
        source: indicator.source,
        name,
        description: descripcion,
        target: target === "" ? null : Number(target),
        targetDescription: targetDesc || null,
        unit: null,
      });
      if (!res.ok) setError(res.error);
      else {
        setGuardado(true);
        router.refresh();
      }
    });
  }

  function retirar() {
    setError(null);
    startTransition(async () => {
      const res = await cambiarEstadoIndicador(indicator.id, indicator.source, false);
      if (!res.ok) setError(res.error);
      else {
        router.refresh();
        onDone();
      }
    });
  }

  return (
    <div className="p-4">
      <div>
        <label htmlFor="ed-nombre" className="block text-sm font-medium">
          ¿Qué se mide?
        </label>
        <textarea
          id="ed-nombre"
          rows={3}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={`${campo} resize-y leading-relaxed`}
        />
      </div>

      <div className="mt-4">
        <label htmlFor="ed-desc" className="block text-sm font-medium">
          Propósito <span className="font-normal text-tx-3">(opcional)</span>
        </label>
        <p className="mt-0.5 text-xs text-tx-3">
          Si lo dejas vacío se conserva el que ya tiene.
        </p>
        <textarea
          id="ed-desc"
          rows={3}
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
          className={`${campo} resize-y leading-relaxed`}
        />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[110px_minmax(0,1fr)]">
        <div>
          <label htmlFor="ed-meta" className="block text-sm font-medium">
            Meta
          </label>
          <input
            id="ed-meta"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className={`${campo} tabular-nums`}
          />
        </div>
        <div>
          <label htmlFor="ed-metadesc" className="block text-sm font-medium">
            ¿Meta de qué?
          </label>
          <input
            id="ed-metadesc"
            value={targetDesc}
            onChange={(e) => setTargetDesc(e.target.value)}
            placeholder="convenios firmados"
            className={campo}
          />
        </div>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-tx-3">
        Cambiar la meta <b className="font-medium">recalcula el avance</b> de los reportes ya
        registrados, porque el porcentaje se deriva de valor sobre meta.
      </p>

      {error ? (
        <div role="alert" className="mt-4 border-l-2 border-danger bg-danger-bg p-3 text-sm text-danger-tx">
          {error}
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={guardar}
          className="inline-flex h-10 items-center gap-2 bg-azul px-5 text-sm text-white hover:bg-azul-claro disabled:opacity-50"
        >
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          Guardar cambios
        </button>
        {guardado ? (
          <span className="inline-flex items-center gap-1.5 text-sm text-ok-tx">
            <Check className="size-4" aria-hidden="true" />
            Guardado
          </span>
        ) : null}
      </div>

      {/* ---------------------------- Retirar ---------------------------- */}
      {isAdmin ? (
        <div className="mt-8 border-t border-border pt-5">
          <div className="text-sm font-medium">Retirar del plan</div>
          <p className="mt-1 text-xs leading-relaxed text-tx-3">
            Deja de contar para el avance y de pedir reporte cada trimestre.{" "}
            <b className="font-medium">No se borra nada</b>: sus {indicator.history.length}{" "}
            {indicator.history.length === 1 ? "reporte sigue" : "reportes siguen"} en el histórico
            y se puede reincorporar después.
          </p>

          {confirmarRetiro ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={retirar}
                className="inline-flex h-9 items-center gap-2 bg-danger px-4 text-sm text-white hover:opacity-90 disabled:opacity-50"
              >
                {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                Sí, retirarlo
              </button>
              <button
                type="button"
                onClick={() => setConfirmarRetiro(false)}
                className="h-9 border border-border-strong px-4 text-sm hover:bg-layer-hover"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmarRetiro(true)}
              className="mt-3 inline-flex h-9 items-center gap-1.5 border border-border-strong px-4 text-sm text-danger-tx hover:bg-danger-bg"
            >
              <Archive className="size-3.5" aria-hidden="true" />
              Retirar indicador
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
