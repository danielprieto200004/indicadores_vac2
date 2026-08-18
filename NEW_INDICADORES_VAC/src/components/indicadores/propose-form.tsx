"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Target, Building2 } from "lucide-react";

import { crearPropuesta } from "@/app/(app)/indicadores/propuestas/actions";

type ObjectiveOption = { id: string; title: string; shortName: string | null };
type AreaOption = { id: string; name: string };

/**
 * Formulario para proponer un indicador.
 *
 * La primera decisión —¿aporta a un objetivo macro o es propio del área?—
 * está arriba y no en un desplegable perdido, porque cambia todo lo demás:
 * si aporta, la propuesta va a revisión; si es propio, queda activo de una.
 * Decírselo al usuario ANTES de que llene el formulario evita la sorpresa
 * de enviar algo y descubrir que no puede reportarlo todavía.
 *
 * Cada opción es un <div> con su <p> de descripción y un <label> que solo
 * envuelve el radio y el título. No depende de que el CSS cambie el display
 * por defecto de ningún elemento — esa dependencia fue lo que rompió el
 * mismo bloque tres veces en el prototipo.
 */
export function ProposeForm({
  areas,
  objectives,
  year,
}: {
  areas: AreaOption[];
  objectives: ObjectiveOption[];
  year: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [areaId, setAreaId] = useState(areas[0]?.id ?? "");
  const [tipo, setTipo] = useState<"macro" | "propio">("macro");
  const [objectiveId, setObjectiveId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [target, setTarget] = useState("");
  const [targetDescription, setTargetDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ needsApproval: boolean } | null>(null);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (tipo === "macro" && !objectiveId) {
      setError("Elige a qué objetivo macro aporta este indicador.");
      return;
    }

    startTransition(async () => {
      const res = await crearPropuesta({
        areaId,
        objectiveId: tipo === "macro" ? objectiveId : null,
        name,
        description,
        target: target === "" ? null : Number(target),
        targetDescription: targetDescription.trim() || null,
        unit: null,
        year,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDone({ needsApproval: res.data.needsApproval });
      router.refresh();
    });
  }

  if (done) {
    return (
      <div className="bg-layer p-6">
        <div className="max-w-xl border-l-2 border-ok bg-ok-bg p-4">
          <div className="text-sm font-semibold text-ok-tx">
            {done.needsApproval ? "Propuesta enviada" : "Indicador creado"}
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-tx-2">
            {done.needsApproval ? (
              <>
                Como aporta a un objetivo macro, un administrador debe aprobarlo antes de que
                puedas reportar avance. Puedes seguir su estado en Propuestas.
              </>
            ) : (
              <>
                Es un indicador propio de tu área, así que ya está activo y puedes reportar avance
                de inmediato.
              </>
            )}
          </p>
        </div>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => router.push("/indicadores")}
            className="h-10 bg-azul px-5 text-sm text-white hover:bg-azul-claro"
          >
            Volver a indicadores
          </button>
          <button
            type="button"
            onClick={() => {
              setDone(null);
              setName("");
              setDescription("");
              setTarget("");
              setTargetDescription("");
            }}
            className="h-10 border border-border-strong px-5 text-sm hover:bg-layer-hover"
          >
            Proponer otro
          </button>
        </div>
      </div>
    );
  }

  const campo =
    "mt-2 h-10 w-full border-0 border-b border-border-strong bg-layer-2 px-3 text-sm focus:border-azul focus:outline-none";

  return (
    <form onSubmit={onSubmit} className="bg-layer p-4">
      {/* ------------------- Decisión 1: ¿de qué tipo es? ------------------ */}
      <fieldset>
        <legend className="text-sm font-medium">¿Qué clase de indicador es?</legend>

        <div className="mt-3 grid gap-px bg-border md:grid-cols-2">
          <div
            className={`bg-layer-2 p-3.5 ${tipo === "macro" ? "ring-2 ring-inset ring-azul" : ""}`}
          >
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="radio"
                name="tipo"
                checked={tipo === "macro"}
                onChange={() => setTipo("macro")}
                className="size-4 shrink-0 accent-azul"
              />
              <Target className="size-4 shrink-0 text-azul" aria-hidden="true" />
              <span className="text-sm font-medium">Aporta a un objetivo macro</span>
            </label>
            <p className="mt-2 text-xs leading-relaxed text-tx-3">
              Suma al avance institucional, así que un administrador debe aprobarlo. No podrás
              reportar hasta que lo haga.
            </p>
          </div>

          <div
            className={`bg-layer-2 p-3.5 ${tipo === "propio" ? "ring-2 ring-inset ring-azul" : ""}`}
          >
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="radio"
                name="tipo"
                checked={tipo === "propio"}
                onChange={() => setTipo("propio")}
                className="size-4 shrink-0 accent-azul"
              />
              <Building2 className="size-4 shrink-0 text-azul" aria-hidden="true" />
              <span className="text-sm font-medium">Es propio del área</span>
            </label>
            <p className="mt-2 text-xs leading-relaxed text-tx-3">
              Se mide igual pero no toca ninguna cifra institucional, así que queda activo de
              inmediato y puedes reportar hoy mismo.
            </p>
          </div>
        </div>
      </fieldset>

      {tipo === "macro" ? (
        <div className="mt-5">
          <label htmlFor="obj" className="block text-sm font-medium">
            ¿A cuál objetivo macro aporta?
          </label>
          <select
            id="obj"
            value={objectiveId}
            onChange={(e) => setObjectiveId(e.target.value)}
            className={`${campo} cursor-pointer`}
          >
            <option value="">Elige un objetivo…</option>
            {objectives.map((o) => (
              <option key={o.id} value={o.id} title={o.title}>
                {o.shortName ?? o.title.slice(0, 90)}
              </option>
            ))}
          </select>
          {objectiveId ? (
            <p className="mt-2 max-w-3xl text-xs leading-relaxed text-tx-3">
              {objectives.find((o) => o.id === objectiveId)?.title}
            </p>
          ) : null}
        </div>
      ) : null}

      {areas.length > 1 ? (
        <div className="mt-5">
          <label htmlFor="area" className="block text-sm font-medium">
            Área responsable
          </label>
          <select
            id="area"
            value={areaId}
            onChange={(e) => setAreaId(e.target.value)}
            className={`${campo} cursor-pointer`}
          >
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="mt-5">
        <label htmlFor="nombre" className="block text-sm font-medium">
          ¿Qué se va a medir?
        </label>
        <p className="mt-0.5 text-xs text-tx-3">
          Empieza por lo que se cuenta. Ej.: «# de experiencias COIL implementadas».
        </p>
        <input
          id="nombre"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={campo}
          placeholder="# de …"
        />
      </div>

      <div className="mt-5">
        <label htmlFor="desc" className="block text-sm font-medium">
          ¿Para qué? <span className="font-normal text-tx-3">(opcional)</span>
        </label>
        <p className="mt-0.5 text-xs text-tx-3">
          El propósito detrás del número. Ayuda a quien revise a entender la propuesta.
        </p>
        <textarea
          id="desc"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="mt-2 w-full resize-y border-0 border-b border-border-strong bg-layer-2 p-3 text-sm leading-relaxed focus:border-azul focus:outline-none"
        />
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="meta" className="block text-sm font-medium">
            Meta del año <span className="font-normal text-tx-3">(opcional)</span>
          </label>
          <p className="mt-0.5 text-xs text-tx-3">
            Si la dejas vacía, el avance se reportará como porcentaje estimado en vez de calcularse.
          </p>
          <input
            id="meta"
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className={`${campo} tabular-nums`}
            placeholder="120"
          />
        </div>
        <div>
          <label htmlFor="metadesc" className="block text-sm font-medium">
            ¿Meta de qué?
          </label>
          <p className="mt-0.5 text-xs text-tx-3">
            Qué se cuenta: convenios, programas, estudiantes… Un «120» solo no dice nada.
          </p>
          <input
            id="metadesc"
            value={targetDescription}
            onChange={(e) => setTargetDescription(e.target.value)}
            className={campo}
            placeholder="convenios firmados"
          />
        </div>
      </div>

      {error ? (
        <div role="alert" className="mt-4 border-l-2 border-danger bg-danger-bg p-3 text-sm text-danger-tx">
          {error}
        </div>
      ) : null}

      <div className="mt-6 flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-10 items-center gap-2 bg-azul px-5 text-sm text-white hover:bg-azul-claro disabled:opacity-50"
        >
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {tipo === "macro" ? "Enviar a revisión" : "Crear indicador"}
        </button>
        <span className="text-xs text-tx-3">Año {year}</span>
      </div>
    </form>
  );
}
