import type { LiveContent, Scene } from "./types";

const scene = (file: string, alt: string, focal: [number, number] = [50, 50]) => ({ src: `/products/${file}.webp`, alt, focal, staged: true });

// Escenas vacías y generadas. Encima va la foto real del marco, multiplicada: el color casi no cambia (docs/entrega-integracion.md).
const place = (name: "papel" | "marfil" | "gris", floor: string, desktop: Scene["spot"]["desktop"], mobile: Scene["spot"]["mobile"]): Scene => ({
  desktop: { src: `/escenas/${name}.webp`, alt: "", focal: [72, 50], staged: true }, mobile: { src: `/escenas/${name}-m.webp`, alt: "", focal: [60, 100], staged: true }, spot: { desktop, mobile }, floor,
});

export const DEFAULT_CONTENT: LiveContent = {
  announcement: null,
  hero: {
    title: "Elige bien. Los vas a usar todos los días.",
    text: "Marco y cristales con tu receta, desde {precio}.",
    cta: { label: "Ver los marcos", href: "/marcos" },
    secondary: { label: "Probármelos", href: "/probador" },
    autoplayMs: 6500,
    slides: [
      { id: "riviera", productSlug: "cat-eye-ambar", color: null, word: "Riviera", tone: "salvia", visible: true, scene: place("papel", "#e6ddd1", [71.2, 65.5, 53.7], [56.5, 63.3, 77.1]) },
      { id: "riva", productSlug: "sol-riva", color: "Dorado con ámbar", word: "Riva", tone: "rosado", visible: true, scene: place("marfil", "#d3bba0", [72.9, 60.4, 44.7], [64.8, 63.4, 70.6]) },
      { id: "perla", productSlug: "optico-perla", color: "Fucsia nacarado", word: "Perla", tone: "menta", visible: true, scene: place("gris", "#cbc2b9", [73.5, 58.6, 44], [66, 62.9, 70]) },
      { id: "manhattan", productSlug: "optico-manhattan", color: "Azul noche con dorado", word: "Manhattan", tone: "miel", visible: true, scene: place("marfil", "#d3bba0", [72.9, 59.3, 44.6], [64.8, 62.6, 70.5]) },
    ],
  },
  sections: (["hero", "novedades", "materiales", "colecciones", "probador", "cristales", "pasos"] as const).map((id) => ({ id, visible: true })),
  showcase: {
    title: "Míralos de cerca",
    tiles: [
      { productSlug: "cat-eye-ambar", color: null, size: "escena", media: scene("riviera-ambiente", "Marco Riviera sobre piedra clara, con sol de lado", [50, 60]) },
      { productSlug: "optico-bauhaus", color: "Dorado rosa", size: "marco", media: null },
      { productSlug: "sol-riva", color: "Plateado con celeste", size: "marco", media: null },
      { productSlug: "optico-oslo", color: "Lila translúcido", size: "marco", media: null },
      { productSlug: "cat-eye-mosaico", color: null, size: "escena", media: scene("brera-angulo", "Marco Brera de lado, sobre fondo azul", [50, 50]) },
    ],
  },
  closeup: { title: "Un marco, tres ánimos", text: "Perla cambia completo con el color. Tócalos y míralo de cerca.", productSlug: "optico-perla" },
  collections: [
    { slug: "ojo-de-gato", title: "Ojo de gato", text: "Punta hacia arriba. Levantan la mirada.", href: "/colecciones/ojo-de-gato", cover: scene("ctx-optico-perla-1", "Marco Perla fucsia junto a peonías", [55, 60]), productSlugs: ["cat-eye-ambar", "cat-eye-mosaico", "optico-perla", "sol-azzurra"], visible: true },
    { slug: "metal-fino", title: "Metal fino", text: "Finos y sobrios. Van a la pega y a todo lo demás.", href: "/colecciones/metal-fino", cover: scene("ctx-optico-bauhaus-1", "Marco Bauhaus sobre un cuaderno, con luz de ventana", [68, 48]), productSlugs: ["optico-bauhaus", "optico-kensington", "optico-camden", "optico-chelsea", "optico-manhattan"], visible: true },
    { slug: "de-sol", title: "De sol", text: "Dorado, verde, celeste. El verano ya llegó.", href: "/colecciones/de-sol", cover: scene("ctx-sol-riva-1", "Lentes de sol Riva sobre la arena, con luz de tarde", [54, 66]), productSlugs: ["sol-riva", "ovalo-negro", "sol-sicilia"], visible: true },
    { slug: "pantalla", title: "Para la pantalla", text: "Filtro azul y sin aumento. No necesitas receta.", href: "/sin-aumento", cover: scene("ctx-optico-oslo-1", "Marco Oslo negro sobre un escritorio", [50, 55]), productSlugs: ["optico-oslo"], visible: true },
  ],
  catalogBreak: { title: "¿Dudas entre dos?", text: "Pruébatelos con tu cámara y decide al tiro.", href: "/probador", label: "Abrir el probador", media: scene("ctx-optico-oslo-2", "Mujer con el marco Oslo negro, frente a su computador", [55, 28]) },
  portrait: scene("ctx-optico-manhattan-2", "Hombre con el marco Manhattan", [50, 30]),
};
