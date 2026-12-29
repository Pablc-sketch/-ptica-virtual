import { demoMode } from "./demo-mode";
import type { AdminData } from "./types";

/** Única puerta de datos del panel. En modo real exige administración antes de entregar nada. */
export async function getAdmin(): Promise<AdminData> {
  if (demoMode()) return (await import("./data-demo")).demoData();
  return (await import("./data-supabase")).supabaseData();
}
