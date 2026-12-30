/** administrador: todo. ventas: pedidos, stock y clientes, sin costos, recetas, precios ni publicación. cliente: sin panel. */
export type Role = "admin" | "ventas" | "customer";
export const ROLE_LABEL: Record<Role, string> = { admin: "Administrador", ventas: "Ventas", customer: "Cliente" };
export const ROLE_NOTE: Record<Role, string> = { admin: "Ve y cambia todo, incluidos costos, precios, recetas y personas.", ventas: "Prepara pedidos y mueve stock. No ve costos, márgenes ni recetas, y no publica.", customer: "Compra en la tienda. No entra al panel." };
/** Secciones que puede abrir ventas. Lo demás exige administrador, también en la base. */
const SALES = ["/admin", "/admin/pedidos", "/admin/stock", "/admin/clientes"];
export const canOpen = (role: Role, path: string) => role === "admin" || (role === "ventas" && SALES.some((p) => (p === "/admin" ? path === p : path === p || path.startsWith(`${p}/`))));
export const isRole = (v: unknown): v is Role => v === "admin" || v === "ventas" || v === "customer";
export type Member = { id: string; email: string; name: string | null; role: Role; since: string; you: boolean };
