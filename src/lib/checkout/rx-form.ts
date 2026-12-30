import { prescriptionFileType } from "@/lib/prescriptions";
import { isUuid } from "./pricing";
import { parsePowers, RX_CONSENT_VERSION, RX_FILE_MAX, RX_FILES_MAX, type RxLine } from "./rx";
import type { RxInput } from "./types";

/**
 * Lo que manda el formulario: `receta` trae [{ key, from, value }], donde `from` apunta a otra línea con la misma receta,
 * y cada archivo va en `receta-archivo:<key>`. Devuelve la primera línea con problema para llevar ahí el foco.
 */
export async function readRx(form: FormData, lines: RxLine[]): Promise<{ ok: true; rx: RxInput[] } | { ok: false; key: string; why: "falta" | "archivo" | "permiso" }> {
  if (!lines.length) return { ok: true, rx: [] };
  if (form.get("receta-acepto") !== "on") return { ok: false, key: lines[0].key, why: "permiso" };
  let raw: Record<string, unknown>[] = [];
  try { const v: unknown = JSON.parse(String(form.get("receta") ?? "[]")); if (Array.isArray(v)) raw = v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object").slice(0, 10); } catch { /* se trata como receta que falta */ }
  const rx: RxInput[] = [], files = new Map<string, string>(); let bytes = 0;
  for (const { key, position } of lines) {
    const own = raw.find((x) => x.key === key), from = typeof own?.from === "string" && own.from !== key ? own.from : key, value = (from === key ? own : raw.find((x) => x.key === from))?.value as Record<string, unknown> | undefined;
    const base = { position, consent_version: RX_CONSENT_VERSION };
    if (value?.source === "escrita") { const v = parsePowers(value); if (!v) return { ok: false, key: from, why: "falta" }; rx.push({ ...base, ...v }); }
    else if (value?.source === "cuenta" && isUuid(value.prescription_id)) rx.push({ ...base, source: "cuenta", prescription_id: value.prescription_id });
    else if (value?.source === "foto") {
      if (!files.has(from)) {
        const f = form.get(`receta-archivo:${from}`);
        if (!(f instanceof File) || !f.size) return { ok: false, key: from, why: "falta" };
        bytes += f.size;
        if (f.size > RX_FILE_MAX || bytes > RX_FILES_MAX) return { ok: false, key: from, why: "archivo" };
        const b = new Uint8Array(await f.arrayBuffer());
        if (!prescriptionFileType(b)) return { ok: false, key: from, why: "archivo" };
        files.set(from, Buffer.from(b).toString("base64"));
      }
      rx.push({ ...base, source: "foto", file: files.get(from)! });
    } else return { ok: false, key: from, why: "falta" };
  }
  return { ok: true, rx };
}
