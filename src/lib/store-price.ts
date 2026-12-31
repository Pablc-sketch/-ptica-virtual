// Único lugar de donde la tienda lee sus precios. Hoy son provisionales: falta que el negocio defina el precio con receta.
// Cuando se conecten las tarifas de Lentia, esta función las trae y el resto de la tienda no cambia.
export type Treatment = "basico" | "antirreflejo" | "filtro-azul";
export type StorePricing = {
  provisional: boolean; source: "lentia" | "tienda";
  /** Marco más cristal básico, en pesos enteros. */
  pairBaseClp: number;
  extras: Record<Treatment, number>;
  /** Tratamiento incluido en el precio "desde". */
  startingTreatment: "basico" | "antirreflejo";
  sunClp: number; screensClp: number;
  /** null: se confirma antes de pagar. */
  shippingClp: number | null;
};
export const PROVISIONAL_PRICING: StorePricing = {
  provisional: true, source: "tienda", pairBaseClp: 28000,
  extras: { basico: 0, antirreflejo: 10000, "filtro-azul": 20000 },
  startingTreatment: "antirreflejo", sunClp: 28000, screensClp: 38000, shippingClp: null,
};
export const getStorePricing = async (): Promise<StorePricing> => PROVISIONAL_PRICING;

const P = PROVISIONAL_PRICING;
export const STARTING_EXTRA_CLP = P.extras[P.startingTreatment];
export const PRICES = {
  optical: P.pairBaseClp + STARTING_EXTRA_CLP, blueLight: P.pairBaseClp + P.extras["filtro-azul"], screens: P.screensClp, sun: P.sunClp,
} as const;
