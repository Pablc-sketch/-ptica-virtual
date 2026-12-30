import { beforeEach, describe, expect, it, vi } from "vitest";
import { orderMargin, totals } from "@/lib/admin/analytics";
import { sampleFrameGlb } from "@/lib/admin/frame-glb";
import { glbBounds, guessAnchors, parseSheet, readGlb } from "@/lib/model3d/glb-tools";
import type { AdminData } from "@/lib/admin/types";

// Capa real del panel contra una base simulada en memoria: comprueba en qué orden se cobra, se guarda y se publica.
type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, files: new Map<string, Uint8Array>(), log: [] as string[], claim: true as boolean | Error, admin: true, role: "admin" as "admin" | "ventas", jar: new Map<string, string>() }));

function query(table: string) {
  let rows = () => h.tables[table] ?? [], patch: Row | null = null, single = false;
  const filters: ((r: Row) => boolean)[] = [];
  const q: Record<string, unknown> = {};
  for (const m of ["select", "order", "limit", "range", "or", "not", "in", "overrideTypes"]) q[m] = () => q;
  q.eq = (k: string, v: unknown) => { filters.push((r) => r[k] === v); return q; };
  q.maybeSingle = q.single = () => { single = true; return q; };
  q.update = (v: Row) => { patch = v; return q; };
  q.insert = (v: Row) => { (h.tables[table] ??= []).push(v); h.log.push(`insert ${table}`); return q; };
  q.upsert = (v: Row) => { (h.tables[table] ??= []).push(v); h.log.push(`upsert ${table}`); return q; };
  q.then = (ok: (v: unknown) => unknown) => {
    const hit = rows().filter((r) => filters.every((f) => f(r)));
    if (patch) { hit.forEach((r) => Object.assign(r, patch)); if (hit.length && "status" in patch) h.log.push(`${table} -> ${patch.status}`); }
    return Promise.resolve({ data: single ? hit[0] ?? null : hit, error: null }).then(ok);
  };
  void rows; rows = () => h.tables[table] ?? [];
  return q;
}
const db = {
  from: query,
  rpc: async (name: string, a: Row) => {
    h.log.push(name);
    if (name === "admin_claim_model_job") {
      if (h.claim instanceof Error) return { data: null, error: h.claim };
      const j = h.tables.model_jobs.find((r) => r.id === a.p_job && r.status === "borrador");
      if (j) j.status = "enviando";
      return { data: Boolean(j), error: null };
    }
    return { data: null, error: null };
  },
  storage: { from: (b: string) => ({
    createSignedUrls: async (p: string[]) => ({ data: p.map((path) => ({ path, signedUrl: `https://firmado/${b}/${path}` })) }),
    upload: async (p: string, d: Uint8Array | Blob) => { h.files.set(`${b}/${p}`, d instanceof Blob ? new Uint8Array(await d.arrayBuffer()) : d); h.log.push(`upload ${b}`); return { error: null }; },
    download: async (p: string) => { const d = h.files.get(`${b}/${p}`); return d ? { data: new Blob([d.slice().buffer as ArrayBuffer]), error: null } : { data: null, error: { message: "x" } }; },
    remove: async (p: string[]) => { p.forEach((x) => h.files.delete(`${b}/${x}`)); return { error: null }; },
  }) },
};
vi.mock("@/lib/admin/staff", () => ({ requireStaff: async () => { if (!h.admin) throw new Error("NEXT_REDIRECT"); return { supabase: db, user: { id: "u" }, role: h.role }; } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (h.jar.has(k) ? { value: h.jar.get(k)! } : undefined), set: (k: string, v: string) => void h.jar.set(k, v) }) }));

const P = "aaaa0000-0000-4000-8000-000000000000", J = "ffff0000-0000-4000-8000-000000000009", TASK = "018a210d-8ba4-705c-b111-1f1776f7f578";
const real = async (): Promise<AdminData> => (await import("@/lib/admin/data-supabase")).supabaseData();
const web = (f: (url: string, init?: RequestInit) => Response | Promise<Response>) => { const m = vi.fn(async (u: string | URL | Request, i?: RequestInit) => f(String(u), i)); vi.stubGlobal("fetch", m); return m; };
const job = (v: Row = {}) => ({ id: J, product_id: P, origin: "fotos", license: "propia", status: "borrador", photo_paths: [1, 2, 3].map((n) => `${P}/${J}/${n}.jpg`), options: { texture: "4k", ultra: true }, estimated_credits: 35, consumed_credits: null, provider_task_id: null, progress: 0, draft_path: null, size_bytes: null, error: null, created_at: "2026-12-29T00:00:00Z", submitted_at: null, ...v });

beforeEach(() => { h.tables = { model_jobs: [job()], product_models: [], products: [], store_settings: [{ id: 1 }] }; h.files.clear(); h.log.length = 0; h.claim = true; h.admin = true; h.role = "admin"; h.jar.clear(); vi.unstubAllGlobals(); vi.stubEnv("MESHY_API_KEY", "clave-de-prueba"); });

describe("generar en modo real, con Meshy simulado", () => {
  it("sin administración no hay datos", async () => { h.admin = false; await expect(real()).rejects.toThrow("NEXT_REDIRECT"); });
  it("reserva antes de cobrar y guarda el número del trabajo", async () => {
    const f = web(() => Response.json({ result: TASK }));
    expect(await (await real()).submitJob(J, 35)).toEqual({ ok: "Generando" });
    expect(h.log).toEqual(["admin_claim_model_job", "model_jobs -> generando"]);
    expect(h.tables.model_jobs[0]).toMatchObject({ status: "generando", provider_task_id: TASK }); expect(f).toHaveBeenCalledTimes(1);
  });
  it("dos clics cobran una sola vez", async () => {
    const f = web(() => Response.json({ result: TASK })), a = await real();
    const r = await Promise.all([a.submitJob(J, 35), a.submitJob(J, 35)]);
    expect(r.filter((x) => x.ok)).toHaveLength(1); expect(f).toHaveBeenCalledTimes(1);
  });
  it("si el costo no es el que se mostró, no llama a Meshy", async () => { const f = web(() => Response.json({})); expect((await (await real()).submitJob(J, 30)).error).toContain("costo cambió"); expect(f).not.toHaveBeenCalled(); });
  it("sobre el tope mensual no llama a Meshy", async () => { h.claim = new Error("credit_cap"); const f = web(() => Response.json({})); expect((await (await real()).submitJob(J, 35)).error).toContain("tope mensual"); expect(f).not.toHaveBeenCalled(); });
  it("sin clave no reserva nada", async () => { vi.stubEnv("MESHY_API_KEY", ""); expect((await (await real()).submitJob(J, 35)).error).toContain("Falta conectar"); expect(h.log).toEqual([]); });
  it("si Meshy lo rechaza queda fallido y sin costo", async () => { web(() => new Response("{}", { status: 402 })); await (await real()).submitJob(J, 35); expect(h.tables.model_jobs[0]).toMatchObject({ status: "fallido", consumed_credits: 0 }); });
  it("si se corta la conexión queda por revisar, no se repite", async () => {
    const f = web(() => { throw new TypeError("fetch failed"); }), a = await real();
    await a.submitJob(J, 35); expect(h.tables.model_jobs[0].status).toBe("incierto");
    expect((await a.submitJob(J, 35)).error).toBeTruthy(); expect(f).toHaveBeenCalledTimes(1);
  });
  it("al terminar guarda el modelo en privado y espera aprobación", async () => {
    h.tables.model_jobs = [job({ status: "generando", provider_task_id: TASK })];
    const glb = sampleFrameGlb();
    web((u) => (u.startsWith("https://api.meshy.ai") ? Response.json({ status: "SUCCEEDED", model_urls: { glb: "https://assets.meshy.ai/x.glb" }, consumed_credits: 35 }) : new Response(glb.slice().buffer as ArrayBuffer)));
    const a = await real();
    expect(await a.refreshJob(J)).toMatchObject({ status: "revision", consumedCredits: 35, sizeBytes: glb.byteLength });
    expect([...h.files.keys()]).toEqual([`modelos-trabajo/${P}/${J}.glb`]); expect(h.tables.product_models).toHaveLength(0);
    expect(await a.reviewJob(J, true)).toEqual({ ok: "Modelo aprobado" });
    expect(h.files.has(`product-models/${P}/${J}.glb`)).toBe(true); expect(h.tables.product_models[0]).toMatchObject({ product_id: P, verified: true, origin: "fotos" });
    expect((await a.reviewJob(J, true)).error).toBeTruthy();
  });
  it("rechazar no publica nada", async () => { h.tables.model_jobs = [job({ status: "revision", draft_path: "x.glb" })]; await (await real()).reviewJob(J, false); expect(h.tables.product_models).toHaveLength(0); expect(h.tables.model_jobs[0].status).toBe("rechazado"); });
  it("un archivo subido se valida en el servidor", async () => {
    const path = `${P}/${J}/modelo.glb`, add = { id: J, productId: P, origin: "archivo" as const, license: "cc-by-meshy" as const, options: { texture: "4k", ultra: true } as const, photos: [], draftPath: path, sizeBytes: 10 };
    h.files.set(`modelos-trabajo/${path}`, new Uint8Array(100));
    expect((await (await real()).createJob(add)).error).toContain("no es un modelo"); expect(h.files.size).toBe(0);
    h.files.set(`modelos-trabajo/${path}`, sampleFrameGlb());
    expect((await (await real()).createJob(add)).ok).toBeTruthy();
  });
  it("un archivo de otro tamaño que el marco no entra", async () => {
    const path = `${P}/${J}/modelo.glb`, sheet = (frameWidth: number) => { const mm = { frameWidth, lensWidth: 50, lensHeight: 40, bridge: 18, temple: 145 }; return parseSheet({ origin: "blender", mm, anchors: guessAnchors(mm), assumed: [] }); };
    const add = (frameWidth: number) => ({ id: J, productId: P, origin: "blender" as const, license: "propia" as const, frame: sheet(frameWidth), options: { texture: "4k", ultra: true } as const, photos: [], draftPath: path, sizeBytes: 10 });
    const b = glbBounds(readGlb(sampleFrameGlb()).json), width = Math.round((b.max[0] - b.min[0]) * 1000);
    h.files.set(`modelos-trabajo/${path}`, sampleFrameGlb());
    expect((await (await real()).createJob(add(width - 12))).error).toContain("no calza"); expect(h.files.size).toBe(0);
    h.files.set(`modelos-trabajo/${path}`, sampleFrameGlb());
    expect((await (await real()).createJob(add(width))).ok).toBe("Modelo listo para revisar"); expect(h.tables.model_jobs.at(-1)).toMatchObject({ origin: "blender", status: "revision", estimated_credits: null });
  });
  it("solo queda comprobado si no hay partes supuestas", async () => {
    const at = (assumed: string[]) => { h.tables.model_jobs = [job({ status: "revision", origin: "blender", draft_path: "x.glb", frame: { variantId: null, assumed } })]; h.tables.product_models = []; h.files.set("modelos-trabajo/x.glb", new Uint8Array(4)); };
    at(["Curva de las varillas"]); expect((await (await real()).reviewJob(J, true, true)).error).toContain("supuestas"); expect(h.tables.product_models).toHaveLength(0);
    at(["Curva de las varillas"]); await (await real()).reviewJob(J, true); expect(h.tables.product_models[0]).toMatchObject({ accuracy: "referencial" });
    at([]); await (await real()).reviewJob(J, true, true); expect(h.tables.product_models[0]).toMatchObject({ accuracy: "comprobado" });
  });
  it("mientras la compra no esté conectada, no se ofrece devolver desde aquí", async () => {
    const a = await real(); expect((await a.money("o")).ready).toBe(false); expect((await a.refund({ id: J, orderId: "o", paymentId: "1", amountClp: 1000, reason: "x" })).error).toContain("No se devolvió nada");
    h.role = "ventas"; const v = await real(); expect(await v.money("o")).toEqual({ ready: false, payments: [], refunds: [] }); expect((await v.refund({ id: J, orderId: "o", paymentId: "1", amountClp: 1000, reason: "x" })).error).toContain("Solo un administrador");
  });
});

describe("versión de prueba completa", () => {
  const demo = async () => (await import("@/lib/admin/data-demo")).demoData();
  it("devolver no pasa de lo pagado, no se repite y cierra el pedido al completarse", async () => {
    let a = await demo(); const o = (await a.orders()).find((x) => x.status === "paid" && x.paymentId)!, ask = (id: string, amountClp: number) => ({ id, orderId: o.id, paymentId: o.paymentId!, amountClp, reason: "Llegó con un detalle" });
    expect((await a.refund(ask("r1", o.totalClp + 1))).error).toContain("más de lo que queda");
    await a.refund(ask("r1", 5000)); a = await demo(); await a.refund(ask("r1", 5000)); a = await demo();
    expect((await a.money(o.id)).refunds.map((r) => r.amountClp)).toEqual([5000]); expect((await a.order(o.id))!.order.status).toBe("paid");
    // Ventas y margen bajan justo lo devuelto, ni un peso más.
    const day = (list: typeof o[]) => totals(list.filter((x) => x.id === o.id)), after = await a.orders();
    expect(day(after).sales).toBe(o.totalClp - 5000); expect(orderMargin(after.find((x) => x.id === o.id)!)).toBe(orderMargin(o)! - 5000);
    await a.refund(ask("r2", o.totalClp - 5000)); a = await demo(); expect((await a.order(o.id))!.order.status).toBe("cancelled");
  });
  it("portada: borrador, publicar, volver atrás y registro", async () => {
    let a = await demo(); const body = structuredClone((await a.content()).published!.body); body.hero.title = "Título nuevo";
    await a.saveDraft(body); a = await demo(); expect((await a.content()).published!.body.hero.title).not.toBe("Título nuevo"); expect((await a.content()).draft!.body.hero.title).toBe("Título nuevo");
    await a.publishDraft(); a = await demo(); const c = await a.content(); expect(c.published!.body.hero.title).toBe("Título nuevo"); expect(c.draft).toBeNull(); expect(c.history).toHaveLength(1);
    await a.restoreContent(c.history[0].id); a = await demo(); expect((await a.content()).published!.body.hero.title).not.toBe("Título nuevo"); expect((await a.audit()).filter((e) => e.table === "site_content")).toHaveLength(3);
  });
  it("permisos y Google se guardan en la prueba", async () => {
    let a = await demo(); const me = (await a.members()).find((m) => m.you)!; expect((await a.setRole(me.email, "ventas")).error).toContain("tu propio permiso");
    await a.setRole("otra@example.com", "ventas"); await a.saveSeo(P, { title: "Un título", description: null, sortOrder: 3, tags: ["metal"] }); a = await demo();
    expect((await a.members()).some((m) => m.email === "otra@example.com")).toBe(true); expect((await a.seo()).find((x) => x.productId === P)).toMatchObject({ title: "Un título", sortOrder: 3, tags: ["metal"] });
  });
  it("los cambios se mantienen entre visitas sin tocar la red", async () => {
    const f = web(() => { throw new Error("la prueba no debe salir a la red"); });
    let a = await demo();
    const o = (await a.orders()).find((x) => x.status === "paid")!;
    expect(await a.moveOrder({ id: o.id, expected: "paid", to: "shipped", note: null, carrier: "Starken", tracking: "EJ-1" })).toEqual({ ok: "Pedido actualizado" });
    a = await demo();
    expect((await a.order(o.id))?.order).toMatchObject({ status: "shipped", carrier: "Starken", tracking: "EJ-1" });
    expect((await a.moveOrder({ id: o.id, expected: "paid", to: "ordered", note: null, carrier: null, tracking: null })).error).toContain("cambió mientras");
    const s = (await a.stock())[0], move = { productId: s.productId, variantId: s.variantId, kind: "entrada" as const, quantity: 4, reason: null, requestId: J };
    await a.moveStock(move); a = await demo(); await a.moveStock(move); a = await demo();
    expect((await a.stock())[0].onHand).toBe(s.onHand + 4);
    expect(f).not.toHaveBeenCalled(); expect(h.log).toEqual([]);
  });
});
