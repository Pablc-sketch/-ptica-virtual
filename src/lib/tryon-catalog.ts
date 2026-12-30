import cuts from "@/data/tryon-frames.json";
import type { CatalogProduct } from "./catalog-types";
import { studioPhoto } from "./studio";

/** Frente recortado: alto, centros de los cristales y bisagra, como fracción del ancho o del alto (scripts/prepare-tryon-frames.py). */
export type Cut = { src: string; h: number; ex: number; ey: number; hy: number; t: string };
export type TryOnFrame = {
  id: string; productId: string; slug: string; name: string; color: string; variantId: string | null; thumb: string; solar: boolean;
  cut: Cut; widthMm: number; templeMm: number;
  /** El ancho sale de las medidas del marco. Si no, es un ancho promedio y se avisa. */
  measured: boolean;
  /** Modelo 3D, si existe para este color. */
  model?: { url: string; widthMm: number } | null;
};
const CUTS = cuts as Record<string, Omit<Cut, "src">>;
export const cutKey = (url: string | null | undefined) => /\/([a-z0-9-]+)\.webp$/.exec(url ?? "")?.[1] ?? "";
/** Ancho total a partir de calibre y puente. Los 16 mm son el espesor de los bordes y las bisagras. */
export const frontWidth = (p: Pick<CatalogProduct, "lensWidthMm" | "bridgeMm">) => (p.lensWidthMm && p.bridgeMm ? 2 * p.lensWidthMm + p.bridgeMm + 16 : null);

/** La identidad viene del producto y su color publicados, nunca del parecido. Solo entran los que tienen un frente recortado. */
export function tryOnFrames(products: CatalogProduct[]): TryOnFrame[] {
  return products.flatMap((p) => {
    const looks = (p.variants ?? []).filter((v) => v.front).map((v) => ({ variantId: v.id as string | null, color: v.name, url: v.front!.url }));
    const list = looks.length ? looks : p.images[0] ? [{ variantId: null, color: p.color ?? "", url: p.images[0].url }] : [];
    const mm = frontWidth(p);
    return list.flatMap((l) => {
      const key = cutKey(l.url), cut = CUTS[key];
      if (!cut) return [];
      return [{ id: l.variantId ? `${p.id}:${l.variantId}` : p.id, productId: p.id, slug: p.slug, name: p.name.split(" · ")[0], color: l.color, variantId: l.variantId, thumb: studioPhoto(l.url)?.url ?? l.url, solar: p.use === "solar",
        cut: { src: `/tryon/marcos/${key}.webp`, ...cut }, widthMm: mm ?? (p.use === "solar" ? 142 : 138), templeMm: p.templeMm ?? 143, measured: mm != null, model: null }];
    });
  });
}
export const initialTryOnFrame = (frames: TryOnFrame[], slug?: string, color?: string) =>
  frames.find((f) => f.slug === slug && f.variantId === color) ?? frames.find((f) => f.slug === slug) ?? frames[0];
