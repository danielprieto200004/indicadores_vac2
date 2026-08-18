// Inventario de evidencias tipo ENLACE (SOLO LECTURA)
// Agrupa los evidence_link por dominio para evaluar si son institucionales.

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltan variables de entorno");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });

/** Misma lógica que parseEvidenceLinks() en la app. */
function parseLinks(raw) {
  if (!raw) return [];
  if (raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((s) => typeof s === "string" && s.trim());
    } catch { /* texto plano */ }
  }
  return raw.trim() ? [raw.trim()] : [];
}

async function fetchAll(table) {
  const rows = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from(table)
      .select("id,evidence_link")
      .not("evidence_link", "is", null)
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

async function main() {
  const rows = [
    ...(await fetchAll("progress_updates")),
    ...(await fetchAll("area_own_updates")),
  ];

  const byDomain = {};
  let total = 0;
  let invalid = 0;
  let arrayFormat = 0;

  for (const r of rows) {
    if (r.evidence_link?.trim().startsWith("[")) arrayFormat++;
    for (const link of parseLinks(r.evidence_link)) {
      total++;
      try {
        const host = new URL(link).hostname.replace(/^www\./, "");
        byDomain[host] = (byDomain[host] ?? 0) + 1;
      } catch {
        invalid++;
      }
    }
  }

  console.log(`
==================== INVENTARIO DE ENLACES ====================

  Avances con enlace ......... ${rows.length}
  Enlaces totales ............ ${total}
  Formato array JSON ......... ${arrayFormat}
  URLs malformadas ........... ${invalid}

DOMINIOS`);
  for (const [d, n] of Object.entries(byDomain).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(4)}  ${d}`);
  }
  console.log("\n===============================================================");
}

main().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(1);
});
