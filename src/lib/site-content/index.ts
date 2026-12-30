import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { parseContent } from "@/lib/admin/content";
import { DEFAULT_CONTENT } from "./default";
import type { LiveContent, SiteContent } from "./types";

export type { Break, LiveContent, Media, Scene, SiteContent } from "./types";
export const CONTENT_TAG = "contenido-tienda";

/** Une lo publicado en el panel con lo que el panel todavía no edita (escenas, retrato y pausa del catálogo). */
export function mergeContent(c: SiteContent | null): LiveContent {
  if (!c) return DEFAULT_CONTENT;
  const scenes = new Map(DEFAULT_CONTENT.hero.slides.map((s) => [`${s.productSlug}|${s.color}`, s.scene]));
  return { ...DEFAULT_CONTENT, ...c, catalogBreak: c.catalogBreak === undefined ? DEFAULT_CONTENT.catalogBreak : c.catalogBreak, portrait: c.portrait ?? DEFAULT_CONTENT.portrait,
    hero: { ...c.hero, slides: c.hero.slides.map((s) => ({ ...s, scene: s.scene ?? scenes.get(`${s.productSlug}|${s.color}`) ?? null })) } };
}
/** Última versión publicada en el panel. Si la base no responde, no tiene nada o llega rota, se usa el respaldo. */
export async function getSiteContent(): Promise<LiveContent> {
  "use cache";
  cacheLife("minutes"); cacheTag(CONTENT_TAG);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return DEFAULT_CONTENT;
  try {
    const { data, error } = await createClient(url, key, { auth: { persistSession: false } }).rpc("store_content").abortSignal(AbortSignal.timeout(4000));
    return error ? DEFAULT_CONTENT : mergeContent(parseContent(data));
  } catch { return DEFAULT_CONTENT; }
}
