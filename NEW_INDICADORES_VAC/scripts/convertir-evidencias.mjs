/**
 * CONVERSIÓN DE LAS EVIDENCIAS QUE YA EXISTÍAN.
 *
 * De aquí en adelante los archivos se convierten al subirlos. Este proceso
 * es para los 39 que ya estaban antes de que existiera esa conversión.
 *
 * Es idempotente: salta lo que ya tenga texto, así que se puede volver a
 * correr sin duplicar trabajo ni gastar de más.
 *
 * NO llama a ninguna API de pago. Solo baja archivos del almacenamiento y
 * les extrae el texto en esta máquina.
 *
 * Uso:  node scripts/convertir-evidencias.mjs
 */

import { createClient } from "@supabase/supabase-js";

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

const MINIMO_UTIL = 40;

const limpiar = (t) =>
  t.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();

const htmlAMarkdown = (html) =>
  html
    .replace(/<h([1-6])[^>]*>(.*?)<\/h\1>/gi, (_, n, t) => `\n${"#".repeat(Number(n))} ${t}\n`)
    .replace(/<li[^>]*>(.*?)<\/li>/gi, (_, t) => `- ${t}\n`)
    .replace(/<\/(ul|ol|p|div|tr)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<t[dh][^>]*>(.*?)<\/t[dh]>/gi, (_, t) => `${t} | `)
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

async function extraer(buffer, nombre) {
  const ext = (nombre.split(".").pop() ?? "").toLowerCase();
  try {
    let texto = "";

    if (ext === "pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const doc = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(doc, { mergePages: true });
      texto = Array.isArray(text) ? text.join("\n\n") : text;
    } else if (ext === "docx") {
      const mammoth = (await import("mammoth")).default;
      const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(buffer) });
      texto = htmlAMarkdown(value);
    } else if (ext === "xlsx" || ext === "xls") {
      const XLSX = await import("xlsx");
      const libro = XLSX.read(buffer, { type: "array" });
      texto = libro.SheetNames.map(
        (h) => `## Hoja: ${h}\n\n${XLSX.utils.sheet_to_csv(libro.Sheets[h])}`,
      ).join("\n\n");
    } else if (["jpg", "jpeg", "png", "gif", "webp"].includes(ext)) {
      return {
        markdown: null,
        caracteres: 0,
        estado: "sin_texto",
        motivo: "Es una imagen: no tiene texto que extraer.",
      };
    } else if (ext === "pptx") {
      return {
        markdown: null,
        caracteres: 0,
        estado: "sin_texto",
        motivo: "Las presentaciones todavía no se convierten.",
      };
    } else {
      return {
        markdown: null,
        caracteres: 0,
        estado: "sin_texto",
        motivo: `No se sabe leer un archivo .${ext}.`,
      };
    }

    const md = limpiar(texto);
    if (md.length < MINIMO_UTIL) {
      return {
        markdown: null,
        caracteres: md.length,
        estado: "sin_texto",
        motivo:
          ext === "pdf"
            ? "El PDF no tiene texto seleccionable: probablemente es un escaneo."
            : "El archivo no contiene texto legible.",
      };
    }
    return { markdown: md, caracteres: md.length, estado: "listo", motivo: null };
  } catch (e) {
    return { markdown: null, caracteres: 0, estado: "error", motivo: String(e?.message ?? e) };
  }
}

const parseRutas = (raw) => {
  if (!raw?.trim()) return [];
  const t = raw.trim();
  if (t.startsWith("[")) {
    try {
      const p = JSON.parse(t);
      if (Array.isArray(p)) return p.filter((s) => typeof s === "string" && s.trim());
    } catch {}
  }
  return [t];
};

/* ------------------------------ ejecución ------------------------------ */

const [a, b] = await Promise.all([
  db.from("progress_updates").select("evidence_path"),
  db.from("area_own_updates").select("evidence_path"),
]);

const rutas = [
  ...new Set([...(a.data ?? []), ...(b.data ?? [])].flatMap((r) => parseRutas(r.evidence_path))),
];

const { data: yaHechas } = await db.from("evidencia_texto").select("ruta");
const hechas = new Set((yaHechas ?? []).map((x) => x.ruta));
const pendientes = rutas.filter((r) => !hechas.has(r));

console.log(`archivos en total: ${rutas.length} · ya convertidos: ${hechas.size} · por convertir: ${pendientes.length}\n`);

const resumen = { listo: 0, sin_texto: 0, error: 0 };

for (const ruta of pendientes) {
  const nombre = decodeURIComponent(ruta.split("/").pop() ?? ruta);
  const { data: archivo, error } = await db.storage.from("evidence").download(ruta);

  if (error || !archivo) {
    console.log(`  ✗ ${nombre.slice(0, 52).padEnd(54)} no está en el almacenamiento`);
    resumen.error++;
    await db.from("evidencia_texto").upsert(
      { ruta, nombre, estado: "error", motivo: "No se encontró el archivo", extraido_en: new Date().toISOString() },
      { onConflict: "ruta" },
    );
    continue;
  }

  const r = await extraer(await archivo.arrayBuffer(), nombre);
  resumen[r.estado]++;

  const marca = r.estado === "listo" ? "✓" : r.estado === "sin_texto" ? "·" : "✗";
  console.log(
    `  ${marca} ${nombre.slice(0, 52).padEnd(54)} ${r.estado === "listo" ? `${r.caracteres} caracteres` : r.motivo?.slice(0, 46)}`,
  );

  await db.from("evidencia_texto").upsert(
    { ruta, nombre, markdown: r.markdown, caracteres: r.caracteres, estado: r.estado, motivo: r.motivo, extraido_en: new Date().toISOString() },
    { onConflict: "ruta" },
  );
}

console.log(`\nlistos: ${resumen.listo} · sin texto: ${resumen.sin_texto} · con error: ${resumen.error}`);
