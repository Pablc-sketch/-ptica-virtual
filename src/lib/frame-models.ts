import { readFile } from "node:fs/promises";
import path from "node:path";
import { canShow, parseFrameModel, type FrameModel } from "@/lib/model3d/frame-model";

// Mientras el panel no guarde los modelos en la base, se leen de public/models. Solo los que están en esta lista.
const FILES: Record<string, string> = { "cat-eye-ambar": "cat-eye-ambar.json", "optico-manhattan": "optico-manhattan.json", "optico-perla": "optico-perla.json", "sol-riva": "sol-riva.json" };

/** `review`: todavía no está aprobado. Se muestra solo en las versiones de prueba y rotulado; en producción nunca. */
export async function frameModel(slug: string): Promise<{ model: FrameModel; review: boolean } | null> {
  const file = FILES[slug];
  if (!file) return null;
  try {
    const model = parseFrameModel(JSON.parse(await readFile(path.join(process.cwd(), "public/models", file), "utf8")));
    if (!model) return null;
    const ok = canShow(model);
    return ok || process.env.VERCEL_ENV !== "production" ? { model, review: !ok } : null;
  } catch { return null; }
}
