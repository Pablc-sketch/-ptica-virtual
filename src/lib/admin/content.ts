// Contenido que se edita en "Portada". Mismos tipos que src/lib/site-content/types.ts de la tienda; al integrar, estos se reemplazan por aquellos.
export const TONES = { salvia: "#c4cfcb", rosado: "#e0c5b8", menta: "#c3d2cb", miel: "#e3cfae", piedra: "#cac7be", musgo: "#cdd3bd", cielo: "#c9d3da", durazno: "#e6cdb9", lago: "#b9c9d2" } as const;
export type Tone = keyof typeof TONES;
export type Media = { src: string; alt: string; focal: [number, number]; staged: boolean };
export type HeroSlide = { id: string; productSlug: string; color: string | null; word: string; tone: Tone; visible: boolean };
export type Tile = { productSlug: string; color: string | null; size: "marco" | "escena"; media: Media | null };
export type Collection = { slug: string; title: string; text: string; href: string; cover: Media; productSlugs: string[]; visible: boolean };
export const SECTIONS = { hero: "Portada", novedades: "Vitrina de marcos", materiales: "Un marco en sus colores", colecciones: "Colecciones", probador: "Probador", cristales: "Cristales", pasos: "Cómo comprar" } as const;
export type SectionId = keyof typeof SECTIONS;
export type Link = { label: string; href: string };
export type SiteContent = {
  announcement: { text: string; href: string | null } | null;
  hero: { title: string; text: string; cta: Link; secondary: Link | null; slides: HeroSlide[]; autoplayMs: number | null };
  sections: { id: SectionId; visible: boolean }[];
  showcase: { title: string; tiles: Tile[] };
  closeup: { title: string; text: string; productSlug: string };
  collections: Collection[];
};
export type ContentVersion = { id: number; status: "borrador" | "publicado" | "anterior"; body: SiteContent; createdAt: string; publishedAt: string | null; by: string | null };
export type ContentState = { published: ContentVersion | null; draft: ContentVersion | null; history: ContentVersion[] };
/** Marcos que se pueden mostrar: solo publicados. */
export type Pickable = { slug: string; name: string; colors: { name: string; image: string | null }[]; image: string | null; priceClp: number | null };

export const LIMITS = { title: 48, text: 140, button: 24, word: 14, notice: 90, collection: 32, alt: 120, slides: 5, tiles: 8, collections: 8 } as const;
export const SLOW = [4000, 15000] as const;
const PATH = /^\/(?!\/)[A-Za-z0-9\-_/?=&#%.]{0,200}$/;
const SRC = /^(\/products\/[a-z0-9\-/.]+|https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/(product-images|contenido-tienda)\/[A-Za-z0-9\-_/.]+)$/;
export const MAX_BODY = 60_000;

/** Lista de problemas en lenguaje simple. Vacía = se puede publicar. */
export function checkContent(c: SiteContent, frames: Pickable[]): string[] {
  const out: string[] = [], by = new Map(frames.map((f) => [f.slug, f]));
  const text = (v: unknown, max: number, what: string, need = true) => { const s = typeof v === "string" ? v.trim() : ""; if (need && !s) out.push(`Falta ${what}.`); else if (s.length > max) out.push(`Sobran ${s.length - max} letras en ${what} (máximo ${max}).`); else if (/[<>]/.test(s)) out.push(`Quita los signos < y > de ${what}.`); };
  const link = (l: Link, what: string) => { text(l.label, LIMITS.button, `el texto del ${what}`); if (!PATH.test(l.href)) out.push(`El ${what} debe llevar a una página de la tienda, por ejemplo /marcos.`); };
  const frame = (slug: string, color: string | null, where: string) => { const f = by.get(slug); if (!f) out.push(`${where}: elige un marco publicado.`); else if (color !== null && !f.colors.some((x) => x.name === color)) out.push(`${where}: ${f.name} no tiene el color ${color}.`); };
  const media = (m: Media | null, where: string) => { if (!m || !SRC.test(m.src)) { out.push(`${where}: falta la foto.`); return; } text(m.alt, LIMITS.alt, `la descripción de la foto en ${where}`); if (!m.focal.every((n) => n >= 0 && n <= 100)) out.push(`${where}: el punto de encuadre no es válido.`); };

  if (c.announcement) { text(c.announcement.text, LIMITS.notice, "el texto del aviso"); if (c.announcement.href !== null && !PATH.test(c.announcement.href)) out.push("El aviso debe llevar a una página de la tienda, por ejemplo /marcos."); }
  text(c.hero.title, LIMITS.title, "el título de la portada"); text(c.hero.text, LIMITS.text, "el texto de la portada");
  link(c.hero.cta, "botón principal"); if (c.hero.secondary) link(c.hero.secondary, "segundo botón");
  if (!c.hero.slides.some((s) => s.visible)) out.push("Deja al menos un marco visible en la portada.");
  if (c.hero.slides.length > LIMITS.slides) out.push(`La portada admite hasta ${LIMITS.slides} marcos.`);
  if (new Set(c.hero.slides.map((s) => s.id)).size !== c.hero.slides.length) out.push("Hay dos marcos de portada con el mismo identificador.");
  if (c.hero.autoplayMs !== null && (c.hero.autoplayMs < SLOW[0] || c.hero.autoplayMs > SLOW[1])) out.push(`El cambio automático va entre ${SLOW[0] / 1000} y ${SLOW[1] / 1000} segundos.`);
  c.hero.slides.forEach((s, i) => { frame(s.productSlug, s.color, `Portada ${i + 1}`); text(s.word, LIMITS.word, `la palabra grande de la portada ${i + 1}`); if (!(s.tone in TONES)) out.push(`Portada ${i + 1}: elige un fondo.`); });
  const ids = Object.keys(SECTIONS);
  if (c.sections.length !== ids.length || new Set(c.sections.map((s) => s.id)).size !== ids.length || !c.sections.every((s) => s.id in SECTIONS)) out.push("El orden de las secciones no está completo.");
  if (!c.sections.some((s) => s.visible)) out.push("Deja al menos una sección visible.");
  text(c.showcase.title, LIMITS.title, "el título de la vitrina");
  if (c.showcase.tiles.length > LIMITS.tiles) out.push(`La vitrina admite hasta ${LIMITS.tiles} marcos.`);
  c.showcase.tiles.forEach((t, i) => { frame(t.productSlug, t.color, `Vitrina ${i + 1}`); if (t.size === "escena" || t.media) media(t.media, `vitrina ${i + 1}`); });
  text(c.closeup.title, LIMITS.title, "el título de los colores"); text(c.closeup.text, LIMITS.text, "el texto de los colores"); frame(c.closeup.productSlug, null, "Un marco en sus colores");
  if (c.collections.length > LIMITS.collections) out.push(`Hay lugar para ${LIMITS.collections} colecciones.`);
  if (new Set(c.collections.map((x) => x.slug)).size !== c.collections.length) out.push("Hay dos colecciones con la misma dirección.");
  c.collections.forEach((x, i) => {
    const w = `Colección ${i + 1}`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(x.slug)) out.push(`${w}: la dirección lleva minúsculas, números y guiones.`);
    text(x.title, LIMITS.collection, `el nombre de la colección ${i + 1}`); text(x.text, LIMITS.text, `el texto de la colección ${i + 1}`);
    if (!PATH.test(x.href)) out.push(`${w}: el enlace debe ser de la tienda.`);
    media(x.cover, `colección ${i + 1}`);
    if (!x.productSlugs.length) out.push(`${w}: agrega al menos un marco.`);
    if (new Set(x.productSlugs).size !== x.productSlugs.length) out.push(`${w}: hay un marco repetido.`);
    x.productSlugs.forEach((s) => { if (!by.has(s)) out.push(`${w}: uno de sus marcos ya no está publicado.`); });
  });
  return [...new Set(out)];
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** Lee lo que llega del formulario o de la base. null si no tiene la forma esperada: así la tienda usa su respaldo y no se rompe. */
export function parseContent(raw: unknown): SiteContent | null {
  if (!isObj(raw)) return null;
  const c = raw as unknown as SiteContent, str = (v: unknown): v is string => typeof v === "string", link = (l: unknown) => isObj(l) && str(l.label) && str(l.href);
  const media = (m: unknown) => m === null || (isObj(m) && str(m.src) && str(m.alt) && Array.isArray(m.focal) && m.focal.length === 2 && m.focal.every((n) => typeof n === "number") && typeof m.staged === "boolean");
  const color = (v: unknown) => v === null || str(v);
  const good = (c.announcement === null || (isObj(c.announcement) && str(c.announcement.text) && color(c.announcement.href)))
    && isObj(c.hero) && str(c.hero.title) && str(c.hero.text) && link(c.hero.cta) && (c.hero.secondary === null || link(c.hero.secondary)) && (c.hero.autoplayMs === null || Number.isInteger(c.hero.autoplayMs))
    && Array.isArray(c.hero.slides) && c.hero.slides.every((s) => isObj(s) && str(s.id) && str(s.productSlug) && color(s.color) && str(s.word) && str(s.tone) && typeof s.visible === "boolean")
    && Array.isArray(c.sections) && c.sections.every((s) => isObj(s) && str(s.id) && typeof s.visible === "boolean")
    && isObj(c.showcase) && str(c.showcase.title) && Array.isArray(c.showcase.tiles) && c.showcase.tiles.every((t) => isObj(t) && str(t.productSlug) && color(t.color) && (t.size === "marco" || t.size === "escena") && media(t.media))
    && isObj(c.closeup) && str(c.closeup.title) && str(c.closeup.text) && str(c.closeup.productSlug)
    && Array.isArray(c.collections) && c.collections.every((x) => isObj(x) && str(x.slug) && str(x.title) && str(x.text) && str(x.href) && x.cover !== null && media(x.cover) && Array.isArray(x.productSlugs) && x.productSlugs.every(str) && typeof x.visible === "boolean");
  return good ? c : null;
}
/** Resumen de lo que cambia al publicar, para confirmar con calma. */
export function contentDiff(a: SiteContent | null, b: SiteContent): string[] {
  if (!a) return ["Primera publicación"];
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y), out: string[] = [];
  if (!same(a.announcement, b.announcement)) out.push(!b.announcement ? "Se quita el aviso superior" : a.announcement ? "Cambia el aviso superior" : "Aparece un aviso superior");
  if (a.hero.title !== b.hero.title) out.push("Título de la portada"); if (a.hero.text !== b.hero.text) out.push("Texto de la portada");
  if (!same([a.hero.cta, a.hero.secondary], [b.hero.cta, b.hero.secondary])) out.push("Botones de la portada");
  if (!same([a.hero.slides, a.hero.autoplayMs], [b.hero.slides, b.hero.autoplayMs])) out.push("Marcos de la portada");
  if (!same(a.sections, b.sections)) out.push("Orden o visibilidad de secciones"); if (!same(a.showcase, b.showcase)) out.push("Vitrina de marcos"); if (!same(a.closeup, b.closeup)) out.push("Un marco en sus colores"); if (!same(a.collections, b.collections)) out.push("Colecciones");
  return out;
}
export const slugify = (s: string) => s.toLocaleLowerCase("es").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
export function moveItem<T>(list: T[], i: number, by: -1 | 1): T[] { const j = i + by; if (j < 0 || j >= list.length) return list; const out = [...list]; [out[i], out[j]] = [out[j], out[i]]; return out; }
