import { cookies } from "next/headers";
import { apply, buildState, decodeActions, DEMO_COOKIE, demoGenerator, encodeActions, type DemoAction, type DemoState } from "./demo-state";
import { contentDiff, type SiteContent } from "./content";
import { CONTENT_COOKIE, contentState, demoAudit, demoEvents, readSaved, writeSaved } from "./demo-content";
import { dayKey } from "./dates";
import { demoCash } from "./demo-cash";
import { friendly } from "./errors";
import { refundable } from "./refunds";
import { ROLE_LABEL, type Member, type Role } from "./roles";
import type { AdminData, Result } from "./types";

const LIBRARY = ([["riviera-ambiente", "Marco Riviera sobre piedra clara, con sol de lado", "Riviera"], ["riviera-cerrado", "Marco Riviera cerrado sobre madera clara", "Riviera"], ["brera-angulo", "Marco Brera de lado, sobre fondo azul", "Brera"], ["brera-ambiente", "Marco Brera en un ambiente claro", "Brera"], ["ctx-optico-bauhaus-1", "Marco Bauhaus sobre un cuaderno, con luz de ventana", "Bauhaus"], ["ctx-optico-oslo-1", "Marco Oslo negro sobre un escritorio", "Oslo"], ["ctx-optico-perla-1", "Marco Perla fucsia junto a peonías", "Perla"], ["ctx-sol-sicilia-1", "Lentes de sol Sicilia sobre madera, junto a limones", "Sicilia"], ["ctx-sol-riva-1", "Lentes de sol Riva al aire libre", "Riva"]] as const).map(([f, alt, frame]) => ({ src: `/products/${f}.webp`, alt, staged: true, frame }));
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
  const saved = readSaved(jar.get(CONTENT_COOKIE)?.value);
  const keep = (table: string, subject: string, ok: string): Result => {
    saved.log.push([now.getTime(), table, subject]);
    const raw = writeSaved(saved);
    if (!raw) return { error: "La versión de prueba guarda poco. Quita algunos marcos o acorta los textos." };
    jar.set(CONTENT_COOKIE, raw, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 });
    return { ok };
  };
  const publish = (body: SiteContent, what: string, ok: string) => {
    const before = contentState(saved, now).published!.body;
    if (!contentDiff(before, body).length) return { error: "No hay cambios que publicar." };
    saved.h = [before, ...saved.h].slice(0, 4); saved.p = body; saved.d = null; saved.n++; saved.t = now.getTime();
    return keep("site_content", what, ok);
  };
  const people: Member[] = [
    { id: "00000000-0000-4000-8000-000000000001", email: "administrador@example.com", name: "Administrador de ejemplo", role: "admin", since: "2026-10-21T12:00:00Z", you: true },
    { id: "00000000-0000-4000-8000-000000000002", email: "ventas@example.com", name: "Persona de ventas", role: "ventas", since: "2026-12-01T12:00:00Z", you: false },
  ];
  const members = (): Member[] => { const list = people.map((m) => ({ ...m, role: saved.roles[m.email] ?? m.role })); for (const [email, role] of Object.entries(saved.roles)) if (!list.some((m) => m.email === email)) list.push({ id: `demo-${email}`, email, name: null, role, since: now.toISOString(), you: false }); return list.filter((m) => m.role !== "customer"); };
  const copy = <T,>(v: T): T => structuredClone(v);
  return {
    demo: true, role: "admin",
    content: async () => copy(contentState(saved, now)),
    pickable: async () => s.products.filter((p) => p.status === "published").map((p) => ({ slug: p.slug, name: p.name, image: p.image, priceClp: p.pairPriceClp, colors: p.variants.map((v) => ({ name: v.name, image: v.image })) })),
    library: async () => LIBRARY,
    saveDraft: async (body) => { saved.d = body; saved.t = now.getTime(); return keep("site_content", "Borrador de la portada", "Borrador guardado"); },
    publishDraft: async () => (saved.d ? publish(saved.d, "Portada publicada", "Publicado en esta prueba") : { error: "No hay un borrador que publicar." }),
    discardDraft: async () => { saved.d = null; return keep("site_content", "Borrador descartado", "Borrador descartado"); },
    restoreContent: async (id) => { const v = contentState(saved, now).history.find((x) => x.id === id); return v ? publish(v.body, `Se volvió a la versión ${id}`, `Se volvió a la versión ${id}`) : { error: "Esa versión ya no está guardada en la prueba." }; },
    seo: async () => s.products.map((p, i) => ({ productId: p.id, title: saved.seo[p.id]?.title ?? null, description: saved.seo[p.id]?.description ?? null, sortOrder: saved.seo[p.id] ? saved.seo[p.id].sortOrder ?? null : i + 1, tags: saved.seo[p.id]?.tags ?? [] })),
    saveSeo: async (id, i) => { saved.seo[id] = i; return keep("product_seo", s.products.find((p) => p.id === id)?.name ?? "Marco", "Guardado"); },
    members: async () => copy(members()),
    setRole: async (email, role: Role) => { const m = members().find((x) => x.email === email); if (m?.you) return { error: friendly(new Error("own_role")) }; saved.roles[email] = role; return keep("profiles", `${email}: ${ROLE_LABEL[role]}`, "Permiso actualizado"); },
    audit: async (limit = 100) => demoAudit(saved, now).slice(0, limit),
    events: async (from, to) => demoEvents(now).filter((e) => e.day >= from && e.day <= to),
    money: async (id) => { const o = s.orders.find((x) => x.id === id), refunds = s.refunds.filter((r) => r.orderId === id); return { ready: true, payments: o?.paidAt && o.paymentId ? [{ id: o.paymentId, amountClp: o.totalClp, refundedClp: refunds.reduce((a, r) => a + r.amountClp, 0) }] : [], refunds: copy(refunds) }; },
    orderRx: async (id) => copy(s.rx.get(id) ?? null),
    orderRxFile: async () => null, // en la versión de prueba no hay recetas de nadie
    confirmRx: async (i) => { const o = s.orders.find((x) => x.id === i.orderId); return !o || o.totalClp !== i.expectedTotalClp ? { error: friendly(new Error("status_conflict")) } : run({ a: "rx", id: i.orderId, p: Object.values(i.prices)[0], t: now.getTime() }, "Precio confirmado en esta prueba"); },
    askRx: async (id, m) => run({ a: "rx", id, m, t: now.getTime() }, "Se pidió otra receta en esta prueba"),
    confirmStock: async (id) => run({ a: "marco", id }, "Marco confirmado en esta prueba"),
    refund: async (i) => {
      if (s.refunds.some((r) => r.id === i.id)) return { ok: "Devolución de prueba registrada" };
      const o = s.orders.find((x) => x.id === i.orderId);
      if (!o?.paidAt || o.paymentId !== i.paymentId || i.amountClp > refundable({ id: i.paymentId, amountClp: o.totalClp, refundedClp: 0 }, s.refunds)) return { error: friendly(new Error("refund_too_high")) };
      return run({ a: "refund", id: i.id, o: i.orderId, m: i.amountClp, r: i.reason, t: now.getTime() }, "Devolución de prueba registrada");
    },
    cash: async (from, to) => { const c = demoCash(s); return copy({ ...c, rows: c.rows.filter((r) => { const d = dayKey(r.paidAt); return d >= from && d <= to; }) }); },
    openAlerts: async () => demoCash(s).alerts.filter((a) => !a.resolvedAt).length,
    resolveAlert: async (id) => run({ a: "alert", id, t: now.getTime() }, "Aviso cerrado"),
    retryLentia: async (id) => run({ a: "retry", id }, "Se enviará otra vez a Lentia"),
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
    createJob: async (i) => ({ ...run({ a: "job", id: i.id, p: i.productId, n: i.photos.length, o: i.options, l: i.license, t: now.getTime(), ...(i.origin !== "fotos" ? { f: 1 as const, ...(i.origin === "blender" ? { b: 1 as const } : {}), ...(i.sizeBytes ? { z: i.sizeBytes } : {}) } : {}) }, i.origin === "fotos" ? "Fotos listas" : "Modelo listo para revisar"), id: i.id }),
    submitJob: async (id, credits) => {
      if (s.jobs.find((j) => j.id === id)?.estimatedCredits !== credits) return { error: "El costo cambió. Revísalo y confirma otra vez." };
      return run({ a: "send", id, t: now.getTime() }, "Generando");
    },
    refreshJob: async (id) => copy(s.jobs.find((j) => j.id === id) ?? null),
    reviewJob: async (id, approve) => run({ a: "review", id, ok: approve }, approve ? "Modelo aprobado" : "Modelo rechazado"),
    generator: async () => demoGenerator(s, now),
  };
}
