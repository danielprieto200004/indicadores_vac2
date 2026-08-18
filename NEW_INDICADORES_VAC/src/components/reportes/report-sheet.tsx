"use client";

import { useState } from "react";
import { Printer } from "lucide-react";

import type { ReportData, ReportIndicator } from "@/server/repositories/report";

/**
 * LA HOJA DEL REPORTE.
 *
 * No es el tablero impreso: es un documento. Por eso la vista previa se ve
 * como una hoja blanca sobre fondo gris y no como una pantalla — quien lo
 * revisa está decidiendo qué va a enviar por correo, y necesita ver el
 * resultado, no una aproximación.
 *
 * Las secciones se activan por casilla porque un reporte para el Consejo no
 * es el mismo que el que se le manda a una escuela: el anexo de 118 filas
 * sobra en el primero y es lo único que importa en el segundo.
 *
 * Todo el estado vive aquí, en el cliente: marcar una casilla no debe
 * costar un viaje al servidor.
 */

const SECCIONES = [
  ["resumen", "Resumen ejecutivo", "Cifras del periodo y lectura general"],
  ["evolucion", "Evolución del año", "Avance por trimestre y trimestres en blanco"],
  ["objetivos", "Objetivos macro en detalle", "Enunciado, meta, responsable e indicadores de cada uno"],
  ["cobertura", "Cobertura por área", "Matriz de qué área aporta a qué objetivo"],
  ["areas", "Áreas y escuelas", "Cada una con sus indicadores"],
  ["atencion", "Indicadores críticos", "Bajo 40%, con la observación reportada"],
  ["sinrep", "Sin reportar", "Los que no registraron avance en el periodo"],
  ["sinEv", "Reportes sin evidencia", "Los que no tienen respaldo adjunto"],
  ["anexo", "Anexo: todos los indicadores", "Listado completo"],
] as const;

type Clave = (typeof SECCIONES)[number][0];

const col = (p: number | null) =>
  p === null ? "#8d8d8d" : p >= 80 ? "#198038" : p >= 40 ? "#ff832b" : "#da1e28";

/** Barra en línea dentro de una celda de tabla. */
function Bb({ percent }: { percent: number }) {
  return (
    <span className="inline-block h-[7px] w-[70px] bg-[#e0e0e0] align-middle">
      <span className="block h-full" style={{ width: `${percent}%`, background: col(percent) }} />
    </span>
  );
}

function valorMeta(i: ReportIndicator) {
  if (i.target === null) return "—";
  return i.value === null ? `meta ${i.target}` : `${i.value} / ${i.target}`;
}

function Avance({ i }: { i: ReportIndicator }) {
  if (i.percent === null) return <span style={{ color: "#8a3800" }}>Sin reportar</span>;
  return (
    <>
      <Bb percent={i.percent} /> <b>{i.percent}%</b>
    </>
  );
}

/** Tabla de indicadores reutilizada en los bloques de objetivo y de área. */
function TablaIndicadores({
  rows,
  segunda,
}: {
  rows: ReportIndicator[];
  segunda: "area" | "objetivo";
}) {
  const ordenadas = [...rows].sort(
    (a, b) =>
      Number(a.percent === null) - Number(b.percent === null) ||
      (a.percent ?? 0) - (b.percent ?? 0),
  );

  return (
    <table className="mt-1.5 w-full border-collapse text-[12px]">
      <thead>
        <tr>
          <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-left text-[10.5px] uppercase tracking-[.3px]">
            Indicador
          </th>
          <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-left text-[10.5px] uppercase tracking-[.3px]">
            {segunda === "area" ? "Área" : "Objetivo macro"}
          </th>
          <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-right text-[10.5px] uppercase tracking-[.3px]">
            Valor / meta
          </th>
          <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-left text-[10.5px] uppercase tracking-[.3px]">
            Avance
          </th>
        </tr>
      </thead>
      <tbody>
        {ordenadas.map((i) => (
          <tr key={i.id}>
            <td className="border-b border-[#e0e0e0] p-[7px_9px]">{i.name}</td>
            <td className="border-b border-[#e0e0e0] p-[7px_9px]">
              {segunda === "area" ? (
                i.areaName
              ) : i.objectiveIndex === null ? (
                <i>propio</i>
              ) : (
                i.objectiveShort
              )}
            </td>
            <td className="border-b border-[#e0e0e0] p-[7px_9px] text-right">{valorMeta(i)}</td>
            <td className="border-b border-[#e0e0e0] p-[7px_9px]">
              <Avance i={i} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Mini4({ items }: { items: { k: string; v: string; color?: string }[] }) {
  return (
    <div className="my-2.5 grid grid-cols-4 gap-2.5">
      {items.map((it) => (
        <div key={it.k} className="bg-[#f4f4f4] p-[8px_10px]">
          <div className="text-[10px] uppercase tracking-[.3px] text-[#6f6f6f]">{it.k}</div>
          <div className="text-[18px] font-semibold" style={{ color: it.color }}>
            {it.v}
          </div>
        </div>
      ))}
    </div>
  );
}

function H4({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="mt-[26px] mb-2.5 break-after-avoid border-b border-[#e0e0e0] pb-1.5 text-[14px] font-semibold">
      {children}
    </h4>
  );
}

function Nota({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 text-[11px] leading-[1.55] text-[#525252]">{children}</p>;
}

export function ReportSheet({ data }: { data: ReportData }) {
  const [on, setOn] = useState<Record<Clave, boolean>>({
    resumen: true,
    evolucion: true,
    objetivos: true,
    cobertura: true,
    areas: true,
    atencion: true,
    sinrep: true,
    sinEv: true,
    anexo: false,
  });

  const t = data.totals;
  const criticos = data.indicators
    .filter((i) => i.status === "rojo")
    .sort((a, b) => (a.percent ?? 0) - (b.percent ?? 0));
  const sinRep = data.indicators.filter((i) => i.percent === null);
  const sinEv = data.indicators
    .filter((i) => i.percent !== null && i.evidenceCount === 0)
    .sort((a, b) => (a.percent ?? 0) - (b.percent ?? 0));
  const conReporte = t.reported;

  // La numeración salta las secciones apagadas: un documento con "1." y
  // luego "4." delata que se recortó algo.
  let n = 0;
  const num = () => ++n;

  const abierto = data.quarters.find((q) => q.status === "abierto");
  const promedioAbierto = abierto?.averagePercent ?? null;

  return (
    <>
      <div className="no-print flex flex-wrap items-center gap-2.5 border-b border-border bg-layer px-6 py-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-9 items-center gap-2 bg-azul px-3.5 text-[13px] font-semibold text-white hover:bg-azul-claro"
        >
          <Printer className="size-4" aria-hidden="true" />
          Descargar PDF
        </button>
        <span className="text-xs text-tx-3">
          Se abre el diálogo de impresión · elige «Guardar como PDF»
        </span>
      </div>

      <div className="grid min-h-[560px] grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* ----------------------- Panel de secciones ---------------------- */}
        <aside className="no-print overflow-y-auto border-b border-border bg-layer p-5 lg:border-b-0 lg:border-r">
          <h3 className="mb-3 text-[13px] font-semibold uppercase tracking-[.32px] text-tx-3">
            Secciones del reporte
          </h3>
          {SECCIONES.map(([k, titulo, desc]) => (
            <label
              key={k}
              className="mb-1.5 block cursor-pointer bg-layer-2 p-[9px_10px] hover:bg-layer-hover"
            >
              <input
                type="checkbox"
                checked={on[k]}
                onChange={(e) => setOn((prev) => ({ ...prev, [k]: e.target.checked }))}
                className="mr-2.5 align-[-1px] accent-azul"
              />
              <span className="text-[13.5px]">{titulo}</span>
              <p className="ml-[25px] mt-1.5 text-[11.5px] leading-[1.45] text-tx-3">{desc}</p>
            </label>
          ))}

          <h3 className="mb-3 mt-6 text-[13px] font-semibold uppercase tracking-[.32px] text-tx-3">
            Alcance
          </h3>
          <p className="text-xs leading-[1.5] text-tx-2">
            Todas las áreas · {data.periodLabel}.
          </p>
        </aside>

        {/* -------------------------- La hoja ------------------------------ */}
        <div className="max-h-[80vh] overflow-y-auto bg-bg p-6 print:max-h-none print:overflow-visible print:bg-white print:p-0">
          <div className="mx-auto max-w-[820px] bg-white p-[44px_48px] text-[#161616] shadow-[0_1px_3px_rgba(0,0,0,.1),0_8px_24px_rgba(0,0,0,.08)] print:max-w-none print:p-0 print:shadow-none">
            {/* Membrete */}
            <div className="mb-6 flex flex-wrap items-end justify-between gap-5 border-b-[3px] border-azul pb-3.5">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[.28px] text-azul">
                  Vicerrectoría Académica · Rectoría Bogotá
                </div>
                <h2 className="mt-1.5 text-[23px] font-normal">Seguimiento de objetivos macro</h2>
              </div>
              <div className="text-right text-[12.5px] capitalize text-[#525252]">
                {data.periodLabel}
                {data.cutoffLabel ? (
                  <>
                    <br />
                    <span className="normal-case">{data.cutoffLabel}</span>
                  </>
                ) : null}
              </div>
            </div>

            {/* ----------------------- 0 · Resumen ------------------------- */}
            {on.resumen ? (
              <>
                <div className="my-4 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                  {[
                    { k: "Avance institucional", v: t.averagePercent === null ? "—" : `${t.averagePercent}%` },
                    { k: "Indicadores", v: String(t.total) },
                    { k: "Requieren atención", v: String(t.danger), c: "#a2191f" },
                    { k: "Sin reportar", v: String(t.missing), c: "#8a3800" },
                  ].map((x) => (
                    <div key={x.k} className="border-l-[3px] border-azul pl-[11px]">
                      <div className="text-[11px] text-[#525252]">{x.k}</div>
                      <div className="text-[26px] font-light leading-[1.15]" style={{ color: x.c }}>
                        {x.v}
                      </div>
                    </div>
                  ))}
                </div>
                <Nota>
                  El plan de desarrollo {data.year} tiene <b>{data.objectives.length} objetivos macro</b>{" "}
                  sostenidos por <b>{t.total} indicadores</b> repartidos en{" "}
                  <b>{data.areas.length} áreas</b>. En este corte reportaron {conReporte};{" "}
                  <b>{t.missing} no lo hicieron</b>. De los que reportaron, {t.ok} alcanzaron el 80% o
                  más de su meta, {t.warn} están entre 40 y 79%, y {t.danger} por debajo del 40%. Solo{" "}
                  {t.withEvidence} de los {conReporte} reportes tienen evidencia adjunta.
                </Nota>
              </>
            ) : null}

            {/* ---------------------- 1 · Evolución ------------------------ */}
            {on.evolucion ? (
              <>
                <H4>{num()}. Evolución del año</H4>
                <table className="mt-1.5 w-full border-collapse text-[12px]">
                  <thead>
                    <tr>
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-left text-[10.5px] uppercase tracking-[.3px]">
                        Trimestre
                      </th>
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-right text-[10.5px] uppercase tracking-[.3px]">
                        Reportaron
                      </th>
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-left text-[10.5px] uppercase tracking-[.3px]">
                        Avance promedio
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.quarters.map((q) => (
                      <tr key={q.quarter}>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px]">{q.label}</td>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px] text-right">
                          {q.status === "futuro" && q.reported === 0 ? "—" : q.reported}
                        </td>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px]">
                          {q.reported === 0 ? (
                            q.status === "futuro" ? (
                              <span style={{ color: "#6f6f6f" }}>Aún no abre</span>
                            ) : (
                              <span style={{ color: "#a2191f" }}>
                                <b>Ningún área reportó</b>
                              </span>
                            )
                          ) : (
                            <>
                              <Bb percent={q.averagePercent ?? 0} /> <b>{q.averagePercent}%</b>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {promedioAbierto !== null && t.averagePercent !== null ? (
                  <Nota>
                    Quien reportó en el trimestre abierto va en <b>{promedioAbierto}%</b>. El avance
                    institucional es <b>{t.averagePercent}%</b> porque los {t.missing} indicadores sin
                    reporte siguen contando con su última cifra conocida. Esos{" "}
                    {promedioAbierto - t.averagePercent} puntos de diferencia son el costo de no
                    reportar a tiempo.
                  </Nota>
                ) : null}
              </>
            ) : null}

            {/* ---------------------- 2 · Objetivos ------------------------ */}
            {on.objetivos ? (
              <>
                <H4>{num()}. Objetivos macro en detalle</H4>
                {data.objectives.map((o) => (
                  <div
                    key={o.index}
                    className="mt-[22px] break-inside-avoid border-t-2 border-azul pt-4"
                  >
                    <div className="text-[10.5px] font-bold uppercase tracking-[.3px] text-azul">
                      Objetivo macro {String(o.index + 1).padStart(2, "0")}
                    </div>
                    <div className="my-[3px_0_6px] text-[15px] font-semibold leading-[1.35]">
                      {o.shortName}
                    </div>
                    <p className="mb-2.5 text-[11.5px] leading-[1.55] text-[#525252]">{o.title}</p>
                    <dl className="mb-2.5 grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-[3px] bg-[#f4f4f4] p-[10px_12px] text-[11.5px]">
                      <dt className="whitespace-nowrap text-[10px] font-bold uppercase tracking-[.3px] text-[#6f6f6f]">
                        Se mide con
                      </dt>
                      <dd className="m-0">{o.measure}</dd>
                      {o.target ? (
                        <>
                          <dt className="whitespace-nowrap text-[10px] font-bold uppercase tracking-[.3px] text-[#6f6f6f]">
                            Meta
                          </dt>
                          <dd className="m-0">{o.target}</dd>
                        </>
                      ) : null}
                      <dt className="whitespace-nowrap text-[10px] font-bold uppercase tracking-[.3px] text-[#6f6f6f]">
                        Responsable
                      </dt>
                      <dd className="m-0">{o.responsible}</dd>
                    </dl>
                    <Mini4
                      items={[
                        {
                          k: "Avance",
                          v: o.averagePercent === null ? "—" : `${o.averagePercent}%`,
                          color: col(o.averagePercent),
                        },
                        { k: "Indicadores", v: String(o.indicators.length) },
                        { k: "Áreas", v: String(o.areaCount) },
                        {
                          k: "Sin reportar",
                          v: String(o.missing),
                          color: o.missing ? "#8a3800" : "#161616",
                        },
                      ]}
                    />
                    <TablaIndicadores rows={o.indicators} segunda="area" />
                  </div>
                ))}
              </>
            ) : null}

            {/* ---------------------- 3 · Cobertura ------------------------ */}
            {on.cobertura ? (
              <>
                <H4>{num()}. Cobertura: qué área aporta a qué objetivo</H4>
                <table className="mt-1.5 w-full border-collapse text-[10.5px]">
                  <thead>
                    <tr>
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[5px_4px] text-left uppercase tracking-[.3px]">
                        Área
                      </th>
                      {data.objectives.map((o) => (
                        <th
                          key={o.index}
                          className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[5px_4px] text-center uppercase tracking-[.3px]"
                        >
                          {String(o.index + 1).padStart(2, "0")}
                        </th>
                      ))}
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[5px_4px] text-right uppercase tracking-[.3px]">
                        Aporta a
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.areas.map((a) => (
                      <tr key={a.name}>
                        <td className="border-b border-[#e0e0e0] p-[5px_4px]">{a.name}</td>
                        {a.contributesTo.map((v, idx) => (
                          <td
                            key={idx}
                            className="border-b border-[#e0e0e0] p-[5px_4px] text-center"
                            style={{ color: v ? "var(--azul)" : "#c6c6c6", fontWeight: v ? 700 : 400 }}
                          >
                            {v ? "●" : "·"}
                          </td>
                        ))}
                        <td className="border-b border-[#e0e0e0] p-[5px_4px] text-right">
                          {a.contributesTo.filter(Boolean).length} de {data.objectives.length}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Nota>
                  {data.areas.filter((a) => !a.contributesTo.some(Boolean)).length > 0 ? (
                    <>
                      {data.areas
                        .filter((a) => !a.contributesTo.some(Boolean))
                        .map((a) => a.name)
                        .join(", ")}{" "}
                      no aporta a ningún objetivo macro: sus indicadores son propios y no cuentan
                      para el plan.{" "}
                    </>
                  ) : (
                    <>Todas las áreas aportan a por lo menos un objetivo. </>
                  )}
                  Los objetivos se numeran igual que en la sección anterior.
                </Nota>
              </>
            ) : null}

            {/* ------------------------ 4 · Áreas -------------------------- */}
            {on.areas ? (
              <>
                <H4>{num()}. Áreas y escuelas</H4>
                {data.areas.map((a) => (
                  <div key={a.name} className="mt-[22px] break-inside-avoid border-t-2 border-azul pt-4">
                    <div className="text-[10.5px] font-bold uppercase tracking-[.3px] text-azul">
                      {a.type === "escuela" ? "Escuela" : a.type === "direccion" ? "Dirección" : "Dependencia"}
                    </div>
                    <div className="my-[3px_0_6px] text-[15px] font-semibold leading-[1.35]">
                      {a.name}
                    </div>
                    <Mini4
                      items={[
                        {
                          k: "Avance",
                          v: a.averagePercent === null ? "—" : `${a.averagePercent}%`,
                          color: col(a.averagePercent),
                        },
                        { k: "Indicadores", v: String(a.total) },
                        {
                          k: "Sin reportar",
                          v: String(a.total - a.reported),
                          color: a.total - a.reported ? "#8a3800" : "#161616",
                        },
                        {
                          k: "Evidencias",
                          v: String(a.evidenceCount),
                          color: a.evidenceCount ? "#161616" : "#8a3800",
                        },
                      ]}
                    />
                    <TablaIndicadores rows={a.indicators} segunda="objetivo" />
                  </div>
                ))}
              </>
            ) : null}

            {/* ----------------------- 5 · Críticos ------------------------ */}
            {on.atencion ? (
              <>
                <H4>
                  {num()}. Indicadores que requieren atención · {criticos.length}
                </H4>
                <table className="mt-1.5 w-full border-collapse text-[12px]">
                  <thead>
                    <tr>
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-left text-[10.5px] uppercase tracking-[.3px]">
                        Indicador
                      </th>
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-left text-[10.5px] uppercase tracking-[.3px]">
                        Área
                      </th>
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-right text-[10.5px] uppercase tracking-[.3px]">
                        Avance
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {criticos.map((i) => (
                      <tr key={i.id}>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px]">
                          {i.name}
                          {i.comment ? (
                            <div className="mt-1 border-l-2 border-[#e0e0e0] pl-[9px] text-[11px] leading-[1.5] text-[#525252]">
                              {i.comment.slice(0, 190)}
                              {i.comment.length > 190 ? "…" : ""}
                            </div>
                          ) : null}
                        </td>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px]">{i.areaName}</td>
                        <td
                          className="border-b border-[#e0e0e0] p-[7px_9px] text-right"
                          style={{ color: "#a2191f" }}
                        >
                          <b>{i.percent}%</b>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}

            {/* ---------------------- 6 · Sin reportar --------------------- */}
            {on.sinrep ? (
              <>
                <H4>
                  {num()}. Sin reportar en el periodo · {sinRep.length}
                </H4>
                <table className="mt-1.5 w-full border-collapse text-[12px]">
                  <thead>
                    <tr>
                      {["Indicador", "Área", "Objetivo macro"].map((h) => (
                        <th
                          key={h}
                          className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-left text-[10.5px] uppercase tracking-[.3px]"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sinRep.map((i) => (
                      <tr key={i.id}>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px]">{i.name}</td>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px]">{i.areaName}</td>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px]">
                          {i.objectiveIndex === null ? <i>propio</i> : i.objectiveShort}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}

            {/* -------------------- 7 · Sin evidencia ---------------------- */}
            {on.sinEv ? (
              <>
                <H4>
                  {num()}. Reportes sin evidencia adjunta · {sinEv.length} de {conReporte}
                </H4>
                {conReporte > 0 ? (
                  <Nota>
                    El <b>{Math.round((sinEv.length / conReporte) * 100)}%</b> de lo reportado no
                    tiene archivo ni enlace que lo respalde, así que no se puede auditar.
                  </Nota>
                ) : null}
                <table className="mt-1.5 w-full border-collapse text-[12px]">
                  <thead>
                    <tr>
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-left text-[10.5px] uppercase tracking-[.3px]">
                        Indicador
                      </th>
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-left text-[10.5px] uppercase tracking-[.3px]">
                        Área
                      </th>
                      <th className="border-b border-[#c6c6c6] bg-[#f4f4f4] p-[7px_9px] text-right text-[10.5px] uppercase tracking-[.3px]">
                        Avance
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sinEv.map((i) => (
                      <tr key={i.id}>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px]">{i.name}</td>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px]">{i.areaName}</td>
                        <td className="border-b border-[#e0e0e0] p-[7px_9px] text-right">
                          {i.percent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}

            {/* ------------------------- 8 · Anexo ------------------------- */}
            {on.anexo ? (
              <>
                <H4>
                  {num()}. Anexo · los {t.total} indicadores
                </H4>
                <table className="mt-1.5 w-full border-collapse text-[11px]">
                  <thead>
                    <tr>
                      {["Indicador", "Área", "Objetivo", "Meta", "Valor", "Avance", "Estado"].map(
                        (h, idx) => (
                          <th
                            key={h}
                            className={`border-b border-[#c6c6c6] bg-[#f4f4f4] p-[5px_6px] text-[10px] uppercase tracking-[.3px] ${
                              idx >= 3 && idx <= 5 ? "text-right" : "text-left"
                            }`}
                          >
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.indicators]
                      .sort(
                        (a, b) =>
                          a.areaName.localeCompare(b.areaName, "es") ||
                          (a.percent ?? -1) - (b.percent ?? -1),
                      )
                      .map((i) => (
                        <tr key={i.id}>
                          <td className="border-b border-[#e0e0e0] p-[5px_6px]">{i.name}</td>
                          <td className="border-b border-[#e0e0e0] p-[5px_6px]">{i.areaName}</td>
                          <td className="border-b border-[#e0e0e0] p-[5px_6px]">
                            {i.objectiveIndex === null
                              ? "propio"
                              : String(i.objectiveIndex + 1).padStart(2, "0")}
                          </td>
                          <td className="border-b border-[#e0e0e0] p-[5px_6px] text-right">
                            {i.target ?? "—"}
                          </td>
                          <td className="border-b border-[#e0e0e0] p-[5px_6px] text-right">
                            {i.value ?? "—"}
                          </td>
                          <td className="border-b border-[#e0e0e0] p-[5px_6px] text-right">
                            {i.percent === null ? "—" : `${i.percent}%`}
                          </td>
                          <td className="border-b border-[#e0e0e0] p-[5px_6px]">
                            {i.status === "verde"
                              ? "Van bien"
                              : i.status === "naranja"
                                ? "En desarrollo"
                                : i.status === "rojo"
                                  ? "Requieren atención"
                                  : "Sin reportar"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </>
            ) : null}

            <div className="mt-8 flex justify-between border-t border-[#e0e0e0] pt-3 text-[10.5px] text-[#6f6f6f]">
              <span>Indicadores VAC · Vicerrectoría Académica</span>
              <span>
                Generado el{" "}
                {new Date().toLocaleDateString("es-CO", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
