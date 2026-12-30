import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FakeMercadoPago, LENTIA_DB, run, signedNotice, sql, STORE_DB } from "./entorno";

// El servidor nuevo frente a cada estado de la base durante la puesta en marcha. Lo llama scripts/ensayar-puesta-en-marcha.sh.
const { state, pendingAfter } = vi.hoisted(() => ({ state: { store: { user: null as string | null, down: false }, lentia: { user: null as string | null, down: false } }, pendingAfter: [] as Promise<unknown>[] }));
vi.mock("@/lib/supabase/server", async () => { const e = await import("./entorno"); return { createClient: async () => ({ ...e.client(e.STORE_DB, state.store), from: () => { const q = { select: () => q, eq: () => q, order: () => q, then: (f: (r: unknown) => unknown) => Promise.resolve({ data: null, error: { code: "42P01" } }).then(f) }; return q; } }) }; });
vi.mock("@supabase/supabase-js", async () => { const e = await import("./entorno"); return { createClient: () => e.client(e.LENTIA_DB, state.lentia) }; });
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "tienda.invalid", "x-forwarded-proto": "https" }) }));
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (f: () => Promise<unknown>) => void pendingAfter.push(f()) }));
import { POST as webhook } from "../../src/app/api/pagos/mercadopago/route";
import { GET as cron } from "../../src/app/api/tareas/tienda/route";
import { storeBackend } from "../../src/lib/checkout/store";
import { flushLentia } from "../../src/lib/lentia-store";

const phase = process.env.ENSAYO, FRAME = "10000000-0000-4000-8000-000000000001", COLOR = "20000000-0000-4000-8000-000000000001", TENANT = "0a000000-0000-4000-8000-000000000001", SECRET = "firma-it", mp = new FakeMercadoPago(phase === "abierta" ? 910000001 : undefined);
let mail = 0;
const buy = () => storeBackend.create({ key: crypto.randomUUID(), items: [{ productId: FRAME, variantId: COLOR, quantity: 1, lens: { kind: "receta", use: "lejos", treatment: "antirreflejo" } }],
  shippingId: "40000000-0000-4000-8000-000000000001", expectedTotalClp: 42000, rx: [{ position: 1, consent_version: "it", source: "escrita", od_sph: -1, od_cyl: null, od_axis: null, od_add: null, oi_sph: -1, oi_cyl: null, oi_axis: null, oi_add: null, pd: null, prism: false }], contact: { name: "Persona Ficticia", email: `p${mail++}@example.invalid`, phone: "+56911111111", region: "Metropolitana", comuna: "Quilicura", street: "Calle", street_number: "1", unit: null, notes: null } });
const order = async (id: string) => (await sql<Record<string, unknown>[]>(STORE_DB, `select * from public.store_orders where id = '${id}'`))[0];
const old = (k: string) => sql<{ order_id: string; access_token: string }[]>(STORE_DB, `select order_id, access_token from public.ensayo_compras where k = '${k}'`).then((r) => r[0]);
const notify = async (id: string) => { const r = await webhook(signedNotice(id, SECRET)); await Promise.all(pendingAfter.splice(0)); return r.status; };
const task = () => cron(new Request("https://tienda.invalid/api/tareas/tienda", { headers: { authorization: "Bearer tarea-it" } }));
const sync = async () => { for (const p of mp.payments.values()) await run(LENTIA_DB, `insert into public.mercadopago_pagos(tenant_id, pago_id, collector_id, fecha, actualizado_en_proveedor, monto, monto_devuelto, estado, medio_pago) values ('${TENANT}', '${p.id}', '555', now(), now(), ${p.transaction_amount}, 0, '${p.status}', 'debito') on conflict (tenant_id, pago_id) do nothing;`); };
const drain = async () => { await run(STORE_DB, "update public.lentia_outbox set next_attempt_at = now() where status = 'pendiente';"); await flushLentia(); };
const sales = async (id: string) => (await sql<unknown[]>(LENTIA_DB, `select 1 from public.ventas where id = '${id}'`)).length;

describe.skipIf(!phase)("puesta en marcha", () => {
  beforeAll(() => {
    for (const [k, v] of Object.entries({ PAYMENTS_SECRET: "secreto-it", MP_ACCESS_TOKEN: "ficticio", MP_WEBHOOK_SECRET: SECRET, LENTIA_SUPABASE_URL: "http://lentia.invalid", LENTIA_PUBLISHABLE_KEY: "ficticia", LENTIA_STORE_SECRET: "llave-it", CRON_SECRET: "tarea-it", NEXT_PUBLIC_SITE_URL: "https://tienda.invalid" })) vi.stubEnv(k, v);
    vi.stubGlobal("fetch", mp.fetch); vi.spyOn(console, "error").mockImplementation(() => {}); vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterAll(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it.runIf(phase === "antes")("página nueva con la base anterior: cerrada, sin caerse y sin perder avisos", async () => {
    expect(await storeBackend.info()).toMatchObject({ open: false }); expect(await storeBackend.rates()).toEqual([]); expect((await storeBackend.availability([FRAME])).size).toBe(0);
    expect((await buy()).ok).toBe(false); expect((await task()).status).toBe(503);
    expect(await notify(mp.pay((await old("pendiente")).order_id, 38000))).toBe(503); // Mercado Pago vuelve a avisar solo
  });
  it.runIf(phase === "cerrada")("todo aplicado y con claves: sigue cerrada, y lo anterior se ve y se puede pagar", async () => {
    expect(await storeBackend.info()).toMatchObject({ open: false, pricesConfirmed: false }); expect(await buy()).toEqual({ ok: false, error: { code: "closed" } });
    expect(await (await task()).json()).toMatchObject({ ok: true });
    const paid = await old("pagada"); expect(await storeBackend.order(paid.order_id, paid.access_token)).toMatchObject({ status: "paid" });
    const waiting = await old("pendiente"); await notify(mp.pay(waiting.order_id, 38000)); expect((await order(waiting.order_id)).status).toBe("paid");
  });
  it.runIf(phase === "abierta")("abrir, vender, cerrar con un pago en curso y apagar el puente", async () => {
    expect((await storeBackend.info()).open).toBe(true);
    const a = await buy(), b = await buy(); if (!a.ok || !b.ok) throw new Error(JSON.stringify([a, b]));
    const pa = mp.pay(a.orderId, 42000); await sync(); await notify(pa); await drain(); expect(await sales(a.orderId)).toBe(1);
    await run(STORE_DB, "update public.store_settings set checkout_open = false;"); await run(LENTIA_DB, "update tienda_interna.config set activo = false;");
    expect(await buy()).toEqual({ ok: false, error: { code: "closed" } });
    const pb = mp.pay(b.orderId, 42000); await sync(); expect(await notify(pb)).toBe(200); expect((await order(b.orderId)).status).toBe("paid");
    await drain(); expect(await sales(b.orderId)).toBe(0);
    await run(LENTIA_DB, "update tienda_interna.config set activo = true;"); await Promise.all([drain(), drain()]); expect(await sales(b.orderId)).toBe(1);
  });
});
