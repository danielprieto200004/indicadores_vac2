import "server-only";

/**
 * CONVERSIÓN DE EVIDENCIAS A MARKDOWN.
 *
 * Se ejecuta UNA vez, al subir el archivo. Convertirlo en cada consulta
 * sería procesar el mismo PDF veinte veces.
 *
 * Y hay una razón mejor que el ahorro: si la conversión falla, se sabe en el
 * momento de subir y se le puede pedir a la persona que mande el original en
 * Word. Descubrirlo seis meses después, cuando alguien pregunte, ya no sirve.
 *
 * Formatos según lo que hay realmente en la plataforma (39 archivos):
 *   PDF 18 · Word 7 · PowerPoint 5 · Excel 3 · JPG 6
 *
 * Los JPG NO se pueden convertir: son fotos, no tienen texto. Eso no es un
 * error del sistema y así se registra —`sin_texto`— para no perseguir un
 * fallo que no existe.
 */

export type Extraccion = {
  markdown: string | null;
  caracteres: number;
  estado: "listo" | "sin_texto" | "error";
  motivo: string | null;
};

/** Un PDF de imágenes devuelve unos pocos caracteres de basura, no cero. */
const MINIMO_UTIL = 40;

const limpiar = (t: string) =>
  t
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

function resultado(texto: string, origen: string): Extraccion {
  const md = limpiar(texto);
  if (md.length < MINIMO_UTIL) {
    return {
      markdown: null,
      caracteres: md.length,
      estado: "sin_texto",
      motivo:
        origen === "pdf"
          ? "El PDF no tiene texto seleccionable: probablemente es un escaneo o una imagen. Sube el archivo original en Word o un PDF generado desde el computador."
          : "El archivo no contiene texto que se pueda leer.",
    };
  }
  return { markdown: md, caracteres: md.length, estado: "listo", motivo: null };
}

export async function extraerMarkdown(
  buffer: ArrayBuffer,
  nombre: string,
): Promise<Extraccion> {
  const ext = (nombre.split(".").pop() ?? "").toLowerCase();

  try {
    switch (ext) {
      case "pdf": {
        const { extractText, getDocumentProxy } = await import("unpdf");
        const doc = await getDocumentProxy(new Uint8Array(buffer));
        const { text } = await extractText(doc, { mergePages: true });
        return resultado(Array.isArray(text) ? text.join("\n\n") : text, "pdf");
      }

      case "docx": {
        const mammoth = (await import("mammoth")).default;
        // A HTML y no a texto plano: conserva títulos y listas, que es lo
        // que hace que el modelo entienda la estructura del documento.
        const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(buffer) });
        return resultado(htmlAMarkdown(value), "docx");
      }

      case "xlsx":
      case "xls": {
        const XLSX = await import("xlsx");
        const libro = XLSX.read(buffer, { type: "array" });
        const partes = libro.SheetNames.map((hoja) => {
          const csv = XLSX.utils.sheet_to_csv(libro.Sheets[hoja]);
          return `## Hoja: ${hoja}\n\n${csv}`;
        });
        return resultado(partes.join("\n\n"), "xlsx");
      }

      case "pptx": {
        return {
          markdown: null,
          caracteres: 0,
          estado: "sin_texto",
          motivo:
            "Las presentaciones todavía no se convierten. Si el contenido importa, adjunta también el documento de respaldo.",
        };
      }

      case "jpg":
      case "jpeg":
      case "png":
      case "gif":
      case "webp": {
        return {
          markdown: null,
          caracteres: 0,
          estado: "sin_texto",
          motivo:
            "Es una imagen: no tiene texto que extraer. Sirve como respaldo visual, pero el asistente no podrá leer su contenido.",
        };
      }

      default:
        return {
          markdown: null,
          caracteres: 0,
          estado: "sin_texto",
          motivo: `No se sabe leer un archivo .${ext}. Los formatos que sí se leen son PDF, Word y Excel.`,
        };
    }
  } catch (e) {
    return {
      markdown: null,
      caracteres: 0,
      estado: "error",
      motivo: `No se pudo procesar el archivo: ${e instanceof Error ? e.message : "error desconocido"}`,
    };
  }
}

/**
 * HTML a Markdown, lo justo para lo que produce mammoth.
 *
 * No se usa una librería completa porque mammoth genera un subconjunto muy
 * pequeño de HTML —encabezados, párrafos, listas, tablas simples— y una
 * dependencia más para eso no se justifica.
 */
function htmlAMarkdown(html: string): string {
  return html
    .replace(/<h([1-6])[^>]*>(.*?)<\/h\1>/gi, (_, n, t) => `\n${"#".repeat(Number(n))} ${t}\n`)
    .replace(/<li[^>]*>(.*?)<\/li>/gi, (_, t) => `- ${t}\n`)
    .replace(/<\/(ul|ol|p|div|tr)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<t[dh][^>]*>(.*?)<\/t[dh]>/gi, (_, t) => `${t} | `)
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
