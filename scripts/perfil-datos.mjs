// Perfil de los datos (SOLO LECTURA) — qué se puede mostrar en un tablero.
import { createClient } from "@supabase/supabase-js";

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

const all = async (t, cols) => {
  const out = [];
  for (let f = 0; ; f += 1000) {
    const { data, error } = await db.from(t).select(cols).range(f, f + 999);
    if (error) throw new Error(`${t}: ${error.message}`);
    if (!data?.length) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
};

const q = (d) => (d ? `${new Date(d).getFullYear()}-Q${Math.floor(new Date(d).getMonth() / 3) + 1}` : "?");

const [areas, macros, contribs, owns, updates, ownUpdates, profiles] = await Promise.all([
  all("areas", "id,name,type,active"),
  all("macro_challenges", "id,reto,year,meta_1_value"),
  all("area_contributions", "id,macro_id,area_id,year,active,meta_area"),
  all("area_own_indicators", "id,area_id,year,active,meta_value"),
  all("progress_updates", "id,contribution_id,period_end,percent,traffic_light,created_at"),
  all("area_own_updates", "id,indicator_id,report_date,percent,traffic_light,created_at"),
  all("profiles", "id,role"),
]);

const byQuarter = {};
for (const u of [...updates.map((u) => ({ d: u.period_end, ...u })), ...ownUpdates.map((u) => ({ d: u.report_date, ...u }))]) {
  const k = q(u.d);
  byQuarter[k] ??= { n: 0, verde: 0, naranja: 0, rojo: 0, sum: 0 };
  byQuarter[k].n++;
  byQuarter[k][u.traffic_light] = (byQuarter[k][u.traffic_light] ?? 0) + 1;
  byQuarter[k].sum += Number(u.percent) || 0;
}

const activeContribs = contribs.filter((c) => c.active);
const perArea = {};
for (const c of activeContribs) {
  const a = areas.find((x) => x.id === c.area_id)?.name ?? "?";
  perArea[a] = (perArea[a] ?? 0) + 1;
}
for (const o of owns.filter((o) => o.active)) {
  const a = areas.find((x) => x.id === o.area_id)?.name ?? "?";
  perArea[a] = (perArea[a] ?? 0) + 1;
}

const perMacro = {};
for (const c of activeContribs) perMacro[c.macro_id] = (perMacro[c.macro_id] ?? 0) + 1;

const updatesPerIndicator = {};
for (const u of updates) updatesPerIndicator[u.contribution_id] = (updatesPerIndicator[u.contribution_id] ?? 0) + 1;
const dist = {};
for (const n of Object.values(updatesPerIndicator)) dist[n] = (dist[n] ?? 0) + 1;

console.log(`
=================== PERFIL DE DATOS ===================

ENTIDADES
  Áreas activas .................. ${areas.filter((a) => a.active).length} de ${areas.length}
  Objetivos (macro) .............. ${macros.length}
  Indicadores con objetivo ....... ${activeContribs.length} activos de ${contribs.length}
  Indicadores propios ............ ${owns.filter((o) => o.active).length} activos de ${owns.length}
  Perfiles ....................... ${profiles.length} (${profiles.filter((p) => p.role === "admin").length} admin, ${profiles.filter((p) => p.role === "member").length} member, ${profiles.filter((p) => p.role === "pending").length} pending)
  Reportes ....................... ${updates.length + ownUpdates.length}

AÑOS
  Objetivos: ${[...new Set(macros.map((m) => m.year))].sort().join(", ")}
  Indicadores: ${[...new Set(contribs.map((c) => c.year))].sort().join(", ")}

SERIE POR TRIMESTRE  (¿hay historia para graficar?)`);
for (const [k, v] of Object.entries(byQuarter).sort()) {
  const avg = Math.round(v.sum / v.n);
  console.log(`  ${k}  ${String(v.n).padStart(3)} reportes · prom ${String(avg).padStart(3)}% · V${v.verde ?? 0} N${v.naranja ?? 0} R${v.rojo ?? 0}`);
}

console.log(`\nINDICADORES POR ÁREA`);
for (const [a, n] of Object.entries(perArea).sort((x, y) => y[1] - x[1])) {
  console.log(`  ${String(n).padStart(3)}  ${a}`);
}

console.log(`\nINDICADORES POR OBJETIVO`);
const counts = Object.values(perMacro).sort((a, b) => b - a);
console.log(`  objetivos con indicadores: ${counts.length} de ${macros.length}`);
console.log(`  máx ${counts[0] ?? 0} · mín ${counts.at(-1) ?? 0} · mediana ${counts[Math.floor(counts.length / 2)] ?? 0}`);

console.log(`\nREPORTES POR INDICADOR  (¿se puede comparar en el tiempo?)`);
for (const [n, c] of Object.entries(dist).sort((a, b) => +a[0] - +b[0])) {
  console.log(`  ${String(c).padStart(3)} indicadores con ${n} reporte(s)`);
}
console.log("\n=======================================================");
