"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Check, Undo2, Target, Building2 } from "lucide-react";

import { aprobarPropuesta, devolverPropuesta } from "@/app/(app)/indicadores/propuestas/actions";
import type { Proposal } from "@/server/repositories/proposals";
import { formatNumber, formatDate } from "@/lib/utils";

/**
 * Una propuesta en la bandeja de revisión.
 *
 * Aprobar es un clic; devolver exige escribir por qué. La asimetría es
 * deliberada: una devolución sin explicación deja al área adivinando qué
 * corregir, y termina en una segunda propuesta igual de mala.
 */
export function ProposalCard({
  proposal: p,
  canReview,
}: {
  proposal: Proposal;
  canReview: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [devolviendo, setDevolviendo] = useState(false);
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);

  function aprobar() {
    setError(null);
    startTransition(async () => {
      const res = await aprobarPropuesta(p.id);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  }

  function devolver() {
    setError(null);
    startTransition(async () => {
      const res = await devolverPropuesta(p.id, nota);
      if (!res.ok) setError(res.error);
      else {
        setDevolviendo(false);
        setNota("");
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-layer p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex h-6 items-center rounded-xl px-2.5 text-xs ${
            p.estado === "devuelto" ? "bg-warn-bg text-warn-tx" : "bg-azul-wash text-azul"
          }`}
        >
          {p.estado === "devuelto" ? "Devuelta para ajustes" : "Esperando revisión"}
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs text-tx-3">
          {p.objectiveId ? (
            <>
              <Target className="size-3" aria-hidden="true" />
              {p.objectiveTitle ?? "Objetivo macro"}
            </>
          ) : (
            <>
              <Building2 className="size-3" aria-hidden="true" />
              Propio del área
            </>
          )}
        </span>
      </div>

      <div className="mt-2 text-sm font-medium leading-snug">{p.name}</div>

      {p.description && p.description !== p.name ? (
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-tx-2">{p.description}</p>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-tx-3">
        <span>{p.areaName}</span>
        <span>
          {p.target !== null
            ? `Meta ${formatNumber(p.target)}${p.targetDescription ? ` ${p.targetDescription}` : ""}`
            : "Sin meta numérica"}
        </span>
        {p.proposedByName ? <span>Propuesto por {p.proposedByName}</span> : null}
        {p.proposedAt ? <span>{formatDate(p.proposedAt)}</span> : null}
      </div>

      {p.reviewNote ? (
        <div className="mt-3 border-l-2 border-warn bg-warn-bg p-3 text-sm text-warn-tx">
          <div className="text-xs font-semibold uppercase tracking-[.32px]">Nota de revisión</div>
          <p className="mt-1 leading-relaxed">{p.reviewNote}</p>
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="mt-3 border-l-2 border-danger bg-danger-bg p-3 text-sm text-danger-tx">
          {error}
        </div>
      ) : null}

      {canReview ? (
        devolviendo ? (
          <div className="mt-3">
            <label htmlFor={`nota-${p.id}`} className="block text-sm font-medium">
              ¿Qué hay que ajustar?
            </label>
            <textarea
              id={`nota-${p.id}`}
              rows={3}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              className="mt-2 w-full resize-y border-0 border-b border-border-strong bg-layer-2 p-3 text-sm leading-relaxed focus:border-azul focus:outline-none"
              placeholder="Ej.: la meta de 500 parece alta frente a la capacidad del área; confirmen con la Dirección antes de fijarla."
            />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={devolver}
                disabled={pending}
                className="inline-flex h-9 items-center gap-2 bg-azul px-4 text-sm text-white hover:bg-azul-claro disabled:opacity-50"
              >
                {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                Devolver
              </button>
              <button
                type="button"
                onClick={() => setDevolviendo(false)}
                className="h-9 border border-border-strong px-4 text-sm hover:bg-layer-hover"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={aprobar}
              disabled={pending}
              className="inline-flex h-9 items-center gap-2 bg-azul px-4 text-sm text-white hover:bg-azul-claro disabled:opacity-50"
            >
              {pending ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="size-3.5" aria-hidden="true" />
              )}
              Aprobar
            </button>
            <button
              type="button"
              onClick={() => setDevolviendo(true)}
              disabled={pending}
              className="inline-flex h-9 items-center gap-2 border border-border-strong px-4 text-sm hover:bg-layer-hover disabled:opacity-50"
            >
              <Undo2 className="size-3.5" aria-hidden="true" />
              Devolver con nota
            </button>
          </div>
        )
      ) : (
        <div className="mt-3 text-xs text-tx-3">
          {p.estado === "devuelto"
            ? "Corrige lo señalado y vuelve a enviarla."
            : "Un administrador la revisará. Te avisaremos cuando haya respuesta."}
        </div>
      )}
    </div>
  );
}
