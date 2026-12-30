export type ModelJobStatus = "borrador" | "enviando" | "generando" | "revision" | "aprobado" | "rechazado" | "fallido" | "incierto";
export const JOB_LABEL: Record<ModelJobStatus, string> = {
  borrador: "Sin enviar", enviando: "Enviando", generando: "Generando", revision: "Por revisar",
  aprobado: "Aprobado", rechazado: "Rechazado", fallido: "Falló", incierto: "Revisar en Meshy",
};
export type ModelOptions = { texture: "2k" | "4k" | "8k"; ultra: boolean };
export const DEFAULT_OPTIONS: ModelOptions = { texture: "4k", ultra: true };

// Créditos de Meshy por modelo a partir de varias fotos, modelo 7.1. Leído en docs.meshy.ai/en/api/pricing (copia del 27-10-2026).
const TEXTURE_CREDITS = { "2k": 30, "4k": 30, "8k": 35 } as const;
const ULTRA_CREDITS = 5;
export const PRICES_READ_ON = "27 de octubre de 2026";
export const estimateCredits = (o: ModelOptions) => TEXTURE_CREDITS[o.texture] + (o.ultra ? ULTRA_CREDITS : 0);
export const creditsToClp = (credits: number, clpPerCredit: number | null) => (clpPerCredit === null ? null : Math.round(credits * clpPerCredit));

export function parseOptions(v: unknown): ModelOptions {
  const o = (v ?? {}) as Partial<ModelOptions>;
  return { texture: o.texture === "2k" || o.texture === "8k" ? o.texture : "4k", ultra: o.ultra !== false };
}

export const PHOTO_SLOTS = [
  { key: "frente", label: "Frente", hint: "De frente, varillas abiertas", required: true },
  { key: "izquierda", label: "Lado izquierdo", hint: "Varilla izquierda completa", required: true },
  { key: "derecha", label: "Lado derecho", hint: "Varilla derecha completa", required: true },
  { key: "atras", label: "Atrás", hint: "Por dentro, varillas abiertas", required: false },
] as const;
export const REVIEW_CHECKS = [
  { key: "forma", label: "La forma del frente y el puente es la del marco real" },
  { key: "varillas", label: "Las dos varillas están completas y son iguales" },
  { key: "color", label: "El color corresponde al que se vende" },
  { key: "inventos", label: "No aparecen logos, piezas ni detalles que el marco no tiene" },
] as const;
