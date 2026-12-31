import photos from "@/data/studio-photos.json";

// Fotos de estudio: mismo marco, fondo blanco parejo y encuadre 3:2 (scripts/prepare-studio-photos.py).
// Sobre un fondo de color se multiplican, así el marco conserva su sombra y el cristal deja ver lo que hay detrás.
const SIZES = photos as unknown as Record<string, [number, number]>;
export type StudioPhoto = { url: string; width: number; height: number };

export function studioPhoto(url: string | null | undefined): StudioPhoto | null {
  const name = /^\/products\/([a-z0-9-]+\.webp)$/.exec(url ?? "")?.[1];
  const size = name ? SIZES[name] : undefined;
  return name && size ? { url: `/products/e/${name}`, width: size[0], height: size[1] } : null;
}

export const TONES = {
  salvia: "#c4cfcb", rosado: "#e0c5b8", menta: "#c3d2cb", miel: "#e3cfae", piedra: "#cac7be",
  musgo: "#cdd3bd", cielo: "#c9d3da", durazno: "#e6cdb9", lago: "#b9c9d2",
} as const;
export type Tone = keyof typeof TONES;

// El fondo se elige para que resalte el color del marco: ámbar sobre salvia, verde sobre rosado, azul sobre miel.
const RULES: [RegExp, Tone][] = [
  [/celeste/, "piedra"], [/verde/, "rosado"], [/multicolor|mosaico/, "durazno"], [/azul/, "miel"], [/lila|morado/, "musgo"],
  [/fucsia/, "menta"], [/rosa/, "cielo"], [/amarillo/, "cielo"], [/ambar/, "salvia"], [/bronce|cafe|carey/, "lago"],
  [/nacarado|cristal/, "rosado"], [/gris|plateado/, "durazno"], [/negro/, "piedra"],
];
export function toneFor(color: string | null | undefined): Tone {
  const c = (color ?? "").toLocaleLowerCase("es").normalize("NFD").replace(/\p{Diacritic}/gu, "");
  return RULES.find(([r]) => r.test(c))?.[1] ?? "salvia";
}
