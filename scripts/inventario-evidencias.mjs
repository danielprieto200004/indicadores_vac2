// Inventario de evidencias (SOLO LECTURA)
// Lista el bucket `evidence` y lo compara con las referencias en la base.
// No borra ni modifica nada.

import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });
const BUCKET = "evidence";

/** Lista recursivamente todos los objetos del bucket. */
async function listAll(prefix = "") {
  const out = [];
  let offset = 0;
  const PAGE = 1000;

  for (;;) {
    const { data, error } = await db.storage
      .from(BUCKET)
      .list(prefix, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`list("${prefix}"): ${error.message}`);
    if (!data || data.length === 0) break;

    for (const item of data) {
      const full = prefix ? `${prefix}/${item.name}` : item.name;
      // En Supabase Storage, las "carpetas" vienen con id === null
      if (item.id === null) {
        out.push(...(await listAll(full)));
      } else {
        out.push({
          path: full,
          size: item.metadata?.size ?? 0,
          mimetype: item.metadata?.mimetype ?? null,
          created_at: item.created_at ?? null,
        });
      }
    }

    if (data.length < PAGE) break;
    offset += PAGE;
  }
  return out;
}

/** Misma lógica que parseEvidencePaths() en la app. */
function parsePaths(raw) {
  if (!raw) return [];
  if (raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter((s) => typeof s === "string" && s.trim());
    } catch { /* texto plano */ }
  }
  return raw.trim() ? [raw.trim()] : [];
}

async function fetchAll(table, columns) {
  const rows = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from(table).select(columns).range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

const mb = (b) => (b / 1024 / 1024).toFixed(1);

async function main() {
  console.log("Leyendo bucket 'evidence'...");
  const blobs = await listAll();
  const blobPaths = new Set(blobs.map((b) => b.path));
  const totalBytes = blobs.reduce((a, b) => a + b.size, 0);

  console.log("Leyendo referencias en la base...");
  const contrib = await fetchAll("progress_updates", "id,evidence_path,evidence_link");
  const own = await fetchAll("area_own_updates", "id,evidence_path,evidence_link");
  const updates = [
    ...contrib.map((r) => ({ ...r, tabla: "progress_updates" })),
    ...own.map((r) => ({ ...r, tabla: "area_own_updates" })),
  ];

  const referenced = new Set();
  const broken = [];
  let withFiles = 0;
  let withLinks = 0;
  let arrayFormat = 0;
  let plainFormat = 0;

  for (const u of updates) {
    const paths = parsePaths(u.evidence_path);
    if (paths.length) {
      withFiles++;
      if (u.evidence_path.trim().startsWith("[")) arrayFormat++;
      else plainFormat++;
    }
    if (u.evidence_link && u.evidence_link.trim()) withLinks++;
    for (const p of paths) {
      referenced.add(p);
      if (!blobPaths.has(p)) broken.push({ tabla: u.tabla, update_id: u.id, path: p });
    }
  }

  const orphans = blobs.filter((b) => !referenced.has(b.path));
  const orphanBytes = orphans.reduce((a, b) => a + b.size, 0);

  const areas = new Set(blobs.map((b) => b.path.split("/")[0]));
  const exts = {};
  for (const b of blobs) {
    const m = b.path.toLowerCase().match(/\.([a-z0-9]{1,8})$/);
    const e = m ? m[1] : "(sin extensión)";
    exts[e] = (exts[e] ?? 0) + 1;
  }
  const biggest = [...blobs].sort((a, b) => b.size - a.size).slice(0, 5);

  console.log(`
==================== INVENTARIO DE EVIDENCIAS ====================

ALMACENAMIENTO
  Archivos en el bucket .............. ${blobs.length}
  Peso total ......................... ${mb(totalBytes)} MB
  Áreas con evidencias ............... ${areas.size}

BASE DE DATOS
  Avances totales .................... ${updates.length}  (aportes: ${contrib.length}, propios: ${own.length})
  Avances con archivo ................ ${withFiles}
  Avances con enlace ................. ${withLinks}
  Rutas únicas referenciadas ......... ${referenced.size}
  Formato de evidence_path ........... ${plainFormat} texto plano / ${arrayFormat} array JSON

CONSISTENCIA
  Archivos referenciados ............. ${referenced.size - broken.length}
  Archivos sin referencia (huérfanos)  ${orphans.length}  (${mb(orphanBytes)} MB)
  Referencias rotas (sin archivo) .... ${broken.length}

TIPOS DE ARCHIVO`);
  for (const [e, n] of Object.entries(exts).sort((a, b) => b[1] - a[1])) {
    console.log(`  .${e.padEnd(22)} ${n}`);
  }

  console.log("\nARCHIVOS MÁS PESADOS");
  for (const b of biggest) console.log(`  ${mb(b.size).padStart(8)} MB  ${b.path}`);

  if (broken.length) {
    console.log("\n⚠ REFERENCIAS ROTAS (la app mostraría un enlace que falla):");
    for (const b of broken.slice(0, 20)) console.log(`  [${b.tabla}] ${b.update_id} -> ${b.path}`);
    if (broken.length > 20) console.log(`  ... y ${broken.length - 20} más`);
  }

  if (orphans.length) {
    console.log("\nHUÉRFANOS (primeros 20):");
    for (const o of orphans.slice(0, 20)) console.log(`  ${mb(o.size).padStart(8)} MB  ${o.path}`);
    if (orphans.length > 20) console.log(`  ... y ${orphans.length - 20} más`);
  }

  console.log("\n==================================================================");
}

main().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(1);
});
