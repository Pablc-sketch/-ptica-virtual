import type { Tone } from "@/lib/studio";

/** Contenido que se edita desde el panel. La tienda solo lee lo publicado; si falta algo, usa el de respaldo. */
export type Media = { src: string; alt: string; focal: [number, number]; staged: boolean };
export type HeroSlide = { id: string; productSlug: string; color: string | null; word: string; tone: Tone; visible: boolean };
export type Tile = { productSlug: string; color: string | null; size: "marco" | "escena"; media: Media | null };
export type Collection = { slug: string; title: string; text: string; href: string; cover: Media; productSlugs: string[]; visible: boolean };
export type SectionId = "hero" | "novedades" | "materiales" | "colecciones" | "probador" | "cristales" | "pasos";
export type SiteContent = {
  announcement: { text: string; href: string | null } | null;
  hero: { title: string; text: string; cta: { label: string; href: string }; secondary: { label: string; href: string } | null; slides: HeroSlide[]; autoplayMs: number | null };
  sections: { id: SectionId; visible: boolean }[];
  showcase: { title: string; tiles: Tile[] };
  closeup: { title: string; text: string; productSlug: string };
  collections: Collection[];
};
