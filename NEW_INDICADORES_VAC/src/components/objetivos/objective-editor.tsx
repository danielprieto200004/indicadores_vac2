"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Trash2, Check } from "lucide-react";

import { guardarObjetivo, eliminarObjetivo } from "@/app/(app)/objetivos/actions";
import type { ObjectiveEdit } from "@/server/repositories/editing";

type Fila = ObjectiveEdit & { indicatorCount: number };

/**
 * Edición de un objetivo macro.
 *
 * El NOMBRE CORTO va primero y con su explicación, aunque en la base sea
 * una columna secundaria: es el campo que más se ve —encabeza cada mosaico
 * del tablero y cada bloque del reporte— y hoy está vacío en los cinco
 * objetivos, así que la aplicación lo está adivinando con un mapa de
 * expresiones regulares que se rompe en cuanto se cree un objetivo nuevo.
 * Llenarlo aquí es lo que hace desaparecer ese parche.
 */
export function ObjectiveEditor({ objective, index }: { objective: Fila; index: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [abierto, setAbierto] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);

  const [f, setF] = useState<ObjectiveEdit>({ ...objective });

  const campo =
    "mt-1.5 w-full border-0 border-b border-border-strong bg-layer-2 px-3 py-2 text-sm focus:border-azul focus:outline-none";

  function guardar() {
    setError(null);
    setGuardado(false);
    startTransition(async () => {
      const res = await guardarObjetivo(f);
      if (!res.ok) setError(res.error);
      else {
        setGuardado(true);
        setAbierto(false);
        router.refresh();
      }
    });
  }

  function eliminar() {
    setError(null);
    startTransition(async () => {
      const res = await eliminarObjetivo(objective.id);
      if (!res.ok) setError(res.error);
      else {
        setConfirmar(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-layer p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs tabular-nums text-tx-3">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="text-sm font-medium">
              {objective.shortName || (
                <span className="text-warn-tx">Sin nombre corto</span>
              )}
            </span>
            {guardado ? (
              <span className="inline-flex items-center gap-1 text-xs text-ok-tx">
                <Check className="size-3" aria-hidden="true" />
                Guardado
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-tx-2">{objective.title}</p>
          <div className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-tx-3">
            <span>{objective.indicatorCount} indicadores</span>
            <span>{objective.responsibleText || "sin responsable"}</span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAbierto((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 border border-border-strong px-3 text-sm hover:bg-layer-hover"
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            {abierto ? "Cerrar" : "Editar"}
          </button>

          {confirmar ? (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={eliminar}
                className="h-9 bg-danger px-3 text-sm text-white hover:opacity-90 disabled:opacity-50"
              >
                Sí, eliminar
              </button>
              <button
                type="button"
                onClick={() => setConfirmar(false)}
                className="h-9 border border-border-strong px-3 text-sm hover:bg-layer-hover"
              >
                Cancelar
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmar(true)}
              className="inline-flex h-9 items-center gap-1.5 border border-border-strong px-3 text-sm text-danger-tx hover:bg-danger-bg"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Eliminar
            </button>
          )}
        </div>
      </div>

      {error ? (
        <div role="alert" className="mt-3 border-l-2 border-danger bg-danger-bg p-3 text-sm text-danger-tx">
          {error}
        </div>
      ) : null}

      {abierto ? (
        <div className="mt-4 border-t border-border pt-4">
          <div>
            <label htmlFor={`c-${objective.id}`} className="block text-sm font-medium">
              Nombre corto
            </label>
            <p className="mt-0.5 text-xs text-tx-3">
              Dos a cuatro palabras. Es lo que encabeza cada mosaico del tablero y cada bloque del
              reporte, donde el enunciado completo no cabe.
            </p>
            <input
              id={`c-${objective.id}`}
              value={f.shortName}
              onChange={(e) => setF({ ...f, shortName: e.target.value })}
              className={campo}
              placeholder="Ej.: Internacionalización"
            />
          </div>

          <div className="mt-4">
            <label htmlFor={`t-${objective.id}`} className="block text-sm font-medium">
              Enunciado del objetivo
            </label>
            <textarea
              id={`t-${objective.id}`}
              rows={4}
              value={f.title}
              onChange={(e) => setF({ ...f, title: e.target.value })}
              className={`${campo} resize-y leading-relaxed`}
            />
          </div>

          <div className="mt-4">
            <label htmlFor={`m-${objective.id}`} className="block text-sm font-medium">
              ¿Cómo se mide?
            </label>
            <textarea
              id={`m-${objective.id}`}
              rows={3}
              value={f.measure}
              onChange={(e) => setF({ ...f, measure: e.target.value })}
              className={`${campo} resize-y leading-relaxed`}
            />
          </div>

          <div className="mt-4">
            <label htmlFor={`r-${objective.id}`} className="block text-sm font-medium">
              Responsable
            </label>
            <input
              id={`r-${objective.id}`}
              value={f.responsibleText}
              onChange={(e) => setF({ ...f, responsibleText: e.target.value })}
              className={campo}
            />
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <div className="text-sm font-medium">Meta 1</div>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="number"
                  step="any"
                  aria-label="Valor de la meta 1"
                  value={f.target1Value ?? ""}
                  onChange={(e) =>
                    setF({ ...f, target1Value: e.target.value === "" ? null : Number(e.target.value) })
                  }
                  className="h-10 w-24 shrink-0 border-0 border-b border-border-strong bg-layer-2 px-3 text-sm tabular-nums focus:border-azul focus:outline-none"
                />
                <input
                  aria-label="Descripción de la meta 1"
                  value={f.target1Desc ?? ""}
                  onChange={(e) => setF({ ...f, target1Desc: e.target.value })}
                  className="h-10 min-w-0 flex-1 border-0 border-b border-border-strong bg-layer-2 px-3 text-sm focus:border-azul focus:outline-none"
                  placeholder="qué se cuenta"
                />
              </div>
            </div>
            <div>
              <div className="text-sm font-medium">
                Meta 2 <span className="font-normal text-tx-3">(opcional)</span>
              </div>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="number"
                  step="any"
                  aria-label="Valor de la meta 2"
                  value={f.target2Value ?? ""}
                  onChange={(e) =>
                    setF({ ...f, target2Value: e.target.value === "" ? null : Number(e.target.value) })
                  }
                  className="h-10 w-24 shrink-0 border-0 border-b border-border-strong bg-layer-2 px-3 text-sm tabular-nums focus:border-azul focus:outline-none"
                />
                <input
                  aria-label="Descripción de la meta 2"
                  value={f.target2Desc ?? ""}
                  onChange={(e) => setF({ ...f, target2Desc: e.target.value })}
                  className="h-10 min-w-0 flex-1 border-0 border-b border-border-strong bg-layer-2 px-3 text-sm focus:border-azul focus:outline-none"
                  placeholder="qué se cuenta"
                />
              </div>
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={guardar}
              className="inline-flex h-10 items-center gap-2 bg-azul px-5 text-sm text-white hover:bg-azul-claro disabled:opacity-50"
            >
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Guardar cambios
            </button>
            <button
              type="button"
              onClick={() => {
                setF({ ...objective });
                setAbierto(false);
              }}
              className="h-10 border border-border-strong px-5 text-sm hover:bg-layer-hover"
            >
              Descartar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
