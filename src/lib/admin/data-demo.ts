import { cookies } from "next/headers";
import { apply, buildState, decodeActions, DEMO_COOKIE, demoGenerator, encodeActions, type DemoAction, type DemoState } from "./demo-state";
import { friendly } from "./errors";
import type { AdminData, Result } from "./types";

/** Datos inventados. Este archivo no importa Supabase ni Meshy a propósito. */
export async function demoData(): Promise<AdminData> {
  const jar = await cookies(); // leer la cookie hace dinámica la página antes de usar la hora
  const now = new Date();
  const actions = decodeActions(jar.get(DEMO_COOKIE)?.value);
  const s: DemoState = buildState(actions, now);

  const run = (x: DemoAction, ok: string): Result => {
    try { apply(s, x, now); } catch (e) { return { error: friendly(e) }; }
    actions.push(x);
    jar.set(DEMO_COOKIE, encodeActions(actions), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 });
    return { ok };
  };
  const copy = <T,>(v: T): T => structuredClone(v);
  return {
    demo: true,
    orders: async (since) => copy(s.orders.filter((o) => !since || o.createdAt >= since || (o.paidAt ?? "") >= since)),
    order: async (id) => { const o = s.orders.find((x) => x.id === id); return o ? copy({ order: o, events: s.events.get(id) ?? [], supplier: { supplierCode: "CODIGO-EJEMPLO", colorCode: "C1", confirmed: true } }) : null; },
    products: async () => copy(s.products),
    stock: async () => copy(s.stock),
    movements: async (itemId, limit = 100) => copy(s.movements.filter((m) => !itemId || m.itemId === itemId).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id).slice(0, limit)),
    settings: async () => copy(s.settings),
    jobs: async () => copy(s.jobs),
    job: async (id) => copy(s.jobs.find((j) => j.id === id) ?? null),
    pending: async () => ({ prescriptions: 0, quotes: 0, drafts: 0 }),
    moveOrder: async (i) => {
      const o = s.orders.find((x) => x.id === i.id);
      if (o && o.status !== i.expected) return { error: friendly(new Error("status_conflict")) };
      return run({ a: "order", id: i.id, to: i.to, t: now.getTime(), ...(i.note ? { note: i.note } : {}), ...(i.carrier ? { carrier: i.carrier } : {}), ...(i.tracking ? { tracking: i.tracking } : {}) }, "Pedido actualizado");
    },
    saveOrderPrivate: async (id, i) => run({ a: "private", id, note: i.note, costs: i.costs }, "Guardado"),
    moveStock: async (i) => actions.some((x) => x.a === "stock" && x.id === i.requestId) ? { ok: "Stock actualizado" }
      : run({ a: "stock", p: i.productId, v: i.variantId, kind: i.kind, q: i.quantity, t: now.getTime(), id: i.requestId, ...(i.reason ? { r: i.reason } : {}) }, "Stock actualizado"),
    setMinStock: async (id, min) => run({ a: "min", id, min }, "Aviso actualizado"),
    saveSettings: async (v) => run({ a: "settings", s: v }, "Costos guardados"),
    savePrice: async (p, i) => run({ a: "price", p, price: i.pairPriceClp, cost: i.frameCostClp }, "Precio guardado"),
    createJob: async (i) => ({ ...run({ a: "job", id: i.id, p: i.productId, n: i.photos.length, o: i.options, l: i.license, t: now.getTime(), ...(i.origin === "archivo" ? { f: 1 as const } : {}) }, "Fotos listas"), id: i.id }),
    submitJob: async (id, credits) => {
      if (s.jobs.find((j) => j.id === id)?.estimatedCredits !== credits) return { error: "El costo cambió. Revísalo y confirma otra vez." };
      return run({ a: "send", id, t: now.getTime() }, "Generando");
    },
    refreshJob: async (id) => copy(s.jobs.find((j) => j.id === id) ?? null),
    reviewJob: async (id, approve) => run({ a: "review", id, ok: approve }, approve ? "Modelo aprobado" : "Modelo rechazado"),
    generator: async () => demoGenerator(s, now),
  };
}
