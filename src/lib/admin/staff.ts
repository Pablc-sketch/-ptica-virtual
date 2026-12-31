import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { demoMode } from "./demo-mode";

/** Administración o ventas. El permiso sirve para mostrar solo lo que corresponde; la base lo exige otra vez en cada lectura. */
export async function requireStaff() {
  if (demoMode()) throw new Error("demo_sin_base");
  const supabase = await createClient(), session = await getSession(supabase);
  if (session.status === "unavailable") throw new Error("auth_unavailable");
  if (session.status === "anonymous") redirect("/admin/login");
  const { data, error } = await supabase.rpc("panel_role");
  // Antes de aplicar la migración del panel no existe "ventas": rige el permiso de siempre.
  if (error?.code === "PGRST202") return { ...(await requireAdmin()), role: "admin" as const };
  if (error) throw new Error("admin_check_failed");
  if (data !== "admin" && data !== "ventas") redirect("/admin/login?error=no-admin");
  return { supabase, user: session.user, role: data as "admin" | "ventas" };
}
