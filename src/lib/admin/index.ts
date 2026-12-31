import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { demoMode } from "./demo-mode";
import type { AdminData } from "./types";

/** Puerta para ventas y administración: Hoy, pedidos, stock y clientes. */
export const getStaff = cache(async (): Promise<AdminData> => {
  await connection(); // el panel depende de la hora y de quién mira: nunca se arma por adelantado
  if (demoMode()) return (await import("./data-demo")).demoData();
  return (await import("./data-supabase")).supabaseData();
});
/** Puerta de siempre: solo administración. Quien es de ventas vuelve a sus pedidos. */
export async function getAdmin(): Promise<AdminData> {
  const data = await getStaff();
  if (data.role !== "admin") redirect("/admin/pedidos");
  return data;
}
