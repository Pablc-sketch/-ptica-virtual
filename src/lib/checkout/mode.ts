/** Compra de demostración: en las vistas previas de Vercel y en local con CHECKOUT_DEMO=1. En producción nunca, aunque exista la variable. */
export function isDemo(env: Partial<Record<string, string>> = process.env): boolean {
  if (env.VERCEL_ENV === "production" || env.CHECKOUT_DEMO === "0") return false;
  return env.VERCEL_ENV === "preview" || env.CHECKOUT_DEMO === "1";
}
