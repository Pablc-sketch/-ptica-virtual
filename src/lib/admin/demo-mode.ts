// Modo de ejemplo: el panel funciona con datos inventados y nunca se conecta a Supabase ni a Meshy.
// - Producción: SIEMPRE apagado, sin variable que lo encienda.
// - Vista previa de Vercel: encendido, para no mostrar datos reales de clientes ni permitir cambios en la base real.
// - Computador de desarrollo: solo con ADMIN_DEMO=1.
export function demoMode(env: Record<string, string | undefined> = process.env): boolean {
  if (env.VERCEL_ENV === "production") return false;
  if (env.VERCEL_ENV === "preview") return true;
  return !env.VERCEL && env.ADMIN_DEMO === "1";
}
