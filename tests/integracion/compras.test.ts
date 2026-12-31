import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { client, FakeMercadoPago, LENTIA_DB, run, signedNotice, sql, STORE_DB } from "./entorno";

// Recorrido completo con dos bases Postgres reales y Mercado Pago imitado. Corre con: bash scripts/probar-compras.sh
const { state, pendingAfter } = vi.hoisted(() => ({ state: { store: { user: null as string | null, down: false }, lentia: { user: null as string | null, down: false } }, pendingAfter: [] as Promise<unknown>[] }));
vi.mock("@/lib/supabase/server", async () => { const e = await import("./entorno"); return { createClient: async () => e.client(e.STORE_DB, state.store) }; });
vi.mock("@supabase/supabase-js", async () => { const e = await import("./entorno"); return { createClient: () => e.client(e.LENTIA_DB, state.lentia) }; });
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "tienda.invalid", "x-forwarded-proto": "https" }) }));
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (f: () => Promise<unknown>) => void pendingAfter.push(f()) }));
import { GET as cron } from "../../src/app/api/tareas/tienda/route";
import { POST as webhook } from "../../src/app/api/pagos/mercadopago/route";
import { refundOrder } from "../../src/lib/checkout/refunds";
import { getAvailability } from "../../src/lib/checkout/availability";
import { stockKey } from "../../src/lib/checkout/pricing";
import { storeBackend } from "../../src/lib/checkout/store";
import { DEFAULT_RX_LIMITS, rxReason } from "../../src/lib/checkout/rx";
import type { CartItem, CheckoutResult, RxInput, RxValue } from "../../src/lib/checkout/types";
import { flushLentia } from "../../src/lib/lentia-store";
import { syncPayment } from "../../src/lib/store-orders";

const LAST = "10000000-0000-4000-8000-000000000001", SHOP = "10000000-0000-4000-8000-000000000002", FREE = "10000000-0000-4000-8000-000000000003", LENTIA = "10000000-0000-4000-8000-000000000004", UNKNOWN = "10000000-0000-4000-8000-000000000005";
const ADMIN = "00000000-0000-4000-8000-00000000000a", TENANT = "0a000000-0000-4000-8000-000000000001", SECRET = "firma-it";
const mp = new FakeMercadoPago();
let mail = 0;
const line = (productId: string, quantity = 1): CartItem => ({ productId, variantId: null, quantity, lens: productId === SHOP || productId === FREE || productId === UNKNOWN ? { kind: "sol" } : { kind: "receta", use: "lejos", treatment: "antirreflejo" } });
const unit = (i: CartItem) => (i.lens.kind === "sol" ? 28000 : 38000);
const total = (items: CartItem[]) => items.reduce((n, i) => n + unit(i) * i.quantity, 4000);
const low = (position: number): RxInput => ({ position, consent_version: "it", source: "escrita", od_sph: -1.25, od_cyl: -0.5, od_axis: 90, od_add: null, oi_sph: -1, oi_cyl: null, oi_axis: null, oi_add: null, pd: null, prism: false });
const buy = (items: CartItem[], over: { key?: string; expected?: number; rx?: RxInput[] } = {}): Promise<CheckoutResult> => storeBackend.create({
  key: over.key ?? crypto.randomUUID(), items, shippingId: "40000000-0000-4000-8000-000000000001", expectedTotalClp: over.expected ?? total(items), rx: over.rx ?? items.flatMap((i, n) => (i.lens.kind === "receta" ? [low(n + 1)] : [])),
  contact: { name: "Persona Ficticia", email: `p${mail++}@example.invalid`, phone: "+56911111111", region: "Metropolitana", comuna: "Quilicura", street: "Calle", street_number: "1", unit: null, notes: null } });
const opened = (r: CheckoutResult) => { if (!r.ok) throw new Error(JSON.stringify(r)); return r; };
const order = async (id: string) => (await sql<Record<string, unknown>[]>(STORE_DB, `select * from public.store_orders where id = '${id}'`))[0];
const one = async (db: string, q: string) => Object.values((await sql<Record<string, unknown>[]>(db, q))[0] ?? {})[0];
/** Lo que hace la sincronización que Lentia ya tiene con Mercado Pago. */
const lentiaSync = async () => { for (const p of mp.payments.values()) if (p.currency_id === "CLP") await run(LENTIA_DB, `insert into public.mercadopago_pagos(tenant_id, pago_id, collector_id, fecha, actualizado_en_proveedor, monto, monto_devuelto, estado, medio_pago)
  values ('${TENANT}', '${p.id}', '555', now(), clock_timestamp(), ${p.transaction_amount}, ${p.transaction_amount_refunded}, '${p.status}', 'debito') on conflict (tenant_id, pago_id) do update set estado = excluded.estado, monto_devuelto = excluded.monto_devuelto, actualizado_en_proveedor = excluded.actualizado_en_proveedor;`); };
const notify = async (id: string) => { const r = await webhook(signedNotice(id, SECRET)); await Promise.all(pendingAfter.splice(0)); return r.status; };
const due = () => run(STORE_DB, "update public.lentia_outbox set next_attempt_at = now() where status = 'pendiente';");
const cash = async () => { const r = JSON.parse((await run(LENTIA_DB, `select set_config('request.jwt.claims', '{"role":"authenticated","sub":"0a000000-0000-4000-8000-00000000000a"}', false) \\g /dev/null
select jsonb_build_object('digital', entro_digital - salio_digital, 'efectivo', entro_efectivo - salio_efectivo) from public.caja_global();`))); return r as { digital: number; efectivo: number }; };
const lentiaStockOf = (n: 1 | 2) => one(LENTIA_DB, `select stock_actual from public.inventario where producto_id = '0a000000-0000-4000-8000-0000000000c${n}'`);

describe.skipIf(!process.env.COMPRAS_IT)("compra completa: tienda, Mercado Pago y Lentia", () => {
  beforeAll(() => {
    for (const [k, v] of Object.entries({ PAYMENTS_SECRET: "secreto-it", MP_ACCESS_TOKEN: "ficticio", MP_WEBHOOK_SECRET: SECRET, LENTIA_SUPABASE_URL: "http://lentia.invalid", LENTIA_PUBLISHABLE_KEY: "ficticia", LENTIA_STORE_SECRET: "llave-it", CRON_SECRET: "tarea-it", NEXT_PUBLIC_SITE_URL: "https://tienda.invalid" })) vi.stubEnv(k, v);
    vi.stubGlobal("fetch", mp.fetch); vi.spyOn(console, "error").mockImplementation(() => {}); vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterAll(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  beforeEach(() => { state.store = Object.assign(state.store, { user: null, down: false }); state.lentia.down = false; mp.down = false; });

  it("dos compras a la vez del último marco de Lentia: una sola llega a pagar", async () => {
    expect((await getAvailability([LAST])).get(stockKey(LAST, null))).toEqual({ state: "ultimas", onHand: 1 });
    const r = await Promise.all([buy([line(LAST)]), buy([line(LAST)])]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.find((x) => !x.ok)).toEqual({ ok: false, error: { code: "out_of_stock", position: null } });
    expect(await one(STORE_DB, "select count(*) from public.store_orders where cancel_reason = 'lentia_sin_stock'")).toBe(1);
    expect((await getAvailability([LAST])).get(stockKey(LAST, null))?.state).toBe("agotado");
    expect(await lentiaStockOf(1)).toBe(1); // apartar no descuenta
  });

  it("ocho compras a la vez del último marco de la tienda: una sola", async () => {
    const r = await Promise.all(Array.from({ length: 8 }, () => buy([line(SHOP)])));
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.filter((x) => !x.ok).every((x) => !x.ok && x.error.code === "out_of_stock")).toBe(true);
  });

  it("doble clic en Pagar: un pedido y un cobro", async () => {
    const key = crypto.randomUUID(), before = mp.preferences.size, items = [line(FREE)], r = (await Promise.all([1, 2, 3, 4].map(() => buy(items, { key })))).map(opened);
    expect(new Set(r.map((x) => x.orderId)).size).toBe(1); expect(new Set(r.map((x) => x.payUrl)).size).toBe(1);
    expect(mp.preferences.size).toBe(before + 1);
    expect([...mp.preferences.values()].at(-1)!.body).toMatchObject({ items: [{ unit_price: 32000 }], external_reference: r[0].orderId, notification_url: "https://tienda.invalid/api/pagos/mercadopago", expires: true });
  });

  it("un total alterado en el navegador no crea pedido", async () => {
    expect(await buy([line(FREE)], { expected: 1000 })).toEqual({ ok: false, error: { code: "total_changed", totalClp: 32000 } });
  });

  it("pago aprobado con ocho avisos simultáneos: una venta, una salida de stock y la caja exacta", async () => {
    const items = [line(LENTIA), line(LENTIA)], o = opened(await buy(items)), before = await cash(), stock = Number(await lentiaStockOf(2)), id = mp.pay(o.orderId, total(items));
    await lentiaSync();
    expect(new Set(await Promise.all(Array.from({ length: 8 }, () => notify(id))))).toEqual(new Set([200]));
    await due(); await flushLentia();
    expect(await order(o.orderId)).toMatchObject({ status: "paid", payment_state: "aprobado", total_clp: 80000, mp_payment_id: id });
    expect(await sql(LENTIA_DB, `select total, estado_pago from public.ventas where id = '${o.orderId}'`)).toEqual([{ total: 80000, estado_pago: "pagada" }]);
    expect(await one(LENTIA_DB, `select sum(cantidad * precio_unitario - descuento) from public.venta_items where venta_id = '${o.orderId}'`)).toBe(80000);
    expect(await lentiaStockOf(2)).toBe(stock - 2);
    const after = await cash(); expect(after.digital - before.digital).toBe(80000); expect(after.efectivo).toBe(before.efectivo);
    expect(await sql(STORE_DB, `select balanced, charged_clp, iva_included_clp, fee_clp, net_clp from public.store_reconciliation where order_id = '${o.orderId}'`, ADMIN)).toEqual([{ balanced: true, charged_clp: 80000, iva_included_clp: 12773, fee_clp: 1200, net_clp: 78800 }]);

    // Devolución parcial pedida dos veces a la vez y respuesta perdida; después el resto.
    state.store.user = ADMIN; const part = crypto.randomUUID(); mp.loseRefundAnswer = true;
    const first = await refundOrder({ id: part, orderId: o.orderId, paymentId: id, amountClp: 10000, reason: "Ajuste acordado" });
    expect(first).toEqual({ ok: false, reason: "uncertain" });
    expect(await refundOrder({ id: part, orderId: o.orderId, paymentId: id, amountClp: 10000, reason: "Ajuste acordado" })).toEqual({ ok: true, status: "aprobada" });
    expect(mp.payments.get(id)!.transaction_amount_refunded).toBe(10000);
    expect(await refundOrder({ id: crypto.randomUUID(), orderId: o.orderId, paymentId: id, amountClp: 70001, reason: "De más" })).toEqual({ ok: false, reason: "too_high" });
    await lentiaSync(); await due(); await flushLentia();
    expect((await cash()).digital - before.digital).toBe(70000); expect((await order(o.orderId)).status).toBe("paid");
    const rest = crypto.randomUUID();
    await Promise.all([1, 2].map(() => refundOrder({ id: rest, orderId: o.orderId, paymentId: id, amountClp: 70000, reason: "Arrepentimiento" })));
    state.store.user = null; await lentiaSync(); await notify(id); await due(); await flushLentia(); await due(); await flushLentia();
    expect(mp.payments.get(id)!.transaction_amount_refunded).toBe(80000); expect(mp.refunds.size).toBe(2);
    expect(await order(o.orderId)).toMatchObject({ status: "cancelled", payment_state: "devuelto", refunded_clp: 80000 });
    expect((await cash()).digital).toBe(before.digital); expect(await lentiaStockOf(2)).toBe(stock);
  });

  it("solo administración puede devolver", async () => {
    const o = opened(await buy([line(FREE)])), id = mp.pay(o.orderId, 32000); await notify(id); const n = mp.refunds.size;
    for (const user of [null, "00000000-0000-4000-8000-00000000000b", "00000000-0000-4000-8000-00000000000d"]) { state.store.user = user; expect(await refundOrder({ id: crypto.randomUUID(), orderId: o.orderId, paymentId: id, amountClp: 1000, reason: "Prueba" })).toEqual({ ok: false, reason: "not_admin" }); }
    expect(mp.refunds.size).toBe(n);
  });

  it("volver del navegador con un pago rechazado o ajeno no marca pagado; el reintento sí", async () => {
    const o = opened(await buy([line(FREE)])), bad = mp.pay(o.orderId, 32000, "rejected");
    await syncPayment(bad); expect(await order(o.orderId)).toMatchObject({ status: "rejected", payment_state: "rechazado", paid_at: null });
    for (const [amount, extra] of [[100, {}], [32000, { live_mode: false }], [32000, { currency_id: "USD" }]] as const) await syncPayment(mp.pay(o.orderId, amount, "approved", extra));
    expect((await order(o.orderId)).paid_at).toBeNull();
    expect(await one(STORE_DB, `select count(*) from public.store_alerts where order_id = '${o.orderId}'`)).toBe(3);
    const again = opened(await storeBackend.retry(o.orderId, o.token)); expect(again.orderId).toBe(o.orderId); expect(again.payUrl).not.toBe(o.payUrl);
    await notify(mp.pay(o.orderId, 32000)); expect((await order(o.orderId)).status).toBe("paid");
    expect(await storeBackend.retry(o.orderId, o.token)).toMatchObject({ ok: false }); // pagado: no se cobra de nuevo
  });

  it("pendiente y después cancelado: guarda el pedido y no cobra dos veces", async () => {
    const o = opened(await buy([line(FREE)])), id = mp.pay(o.orderId, 32000, "pending"); await notify(id);
    expect((await order(o.orderId)).payment_state).toBe("pendiente"); expect(await storeBackend.retry(o.orderId, o.token)).toMatchObject({ ok: false });
    mp.set(id, { status: "cancelled" }); await notify(id); expect((await order(o.orderId)).status).toBe("rejected");
  });

  it("Mercado Pago o la base caídos: el aviso se repite y se registra una vez", async () => {
    const o = opened(await buy([line(FREE)])), id = mp.pay(o.orderId, 32000);
    mp.down = true; expect(await notify(id)).toBe(503); mp.down = false;
    state.store.down = true; expect(await notify(id)).toBe(503); state.store.down = false;
    expect((await order(o.orderId)).status).toBe("pending_payment");
    expect(await notify(id)).toBe(200); expect((await order(o.orderId)).status).toBe("paid");
  });

  it("Lentia caída: no abre cobros de sus marcos y un pago ya hecho espera en la cola sin duplicarse", async () => {
    const o = opened(await buy([line(LENTIA)])), id = mp.pay(o.orderId, 42000), stock = Number(await lentiaStockOf(2));
    state.lentia.down = true;
    expect(await buy([line(LENTIA)])).toEqual({ ok: false, error: { code: "stock_unknown" } });
    expect(await storeBackend.retry(o.orderId, o.token)).toEqual({ ok: false, error: { code: "stock_unknown" } }); expect((await order(o.orderId)).status).toBe("pending_payment");
    expect(await notify(id)).toBe(200); expect((await order(o.orderId)).status).toBe("paid");
    state.lentia.down = false; await due(); await flushLentia(o.orderId); // Lentia aún no ve el pago en su propia sincronización
    expect(await one(STORE_DB, `select last_error from public.lentia_outbox where order_id = '${o.orderId}' and kind = 'venta'`)).toContain("pago_sin_archivo");
    await lentiaSync(); await due(); await Promise.all([flushLentia(), flushLentia(), flushLentia()]);
    expect(await one(STORE_DB, `select status from public.lentia_outbox where order_id = '${o.orderId}' and kind = 'venta'`)).toBe("hecho");
    expect(await one(LENTIA_DB, `select count(*) from public.ventas where id = '${o.orderId}'`)).toBe(1); expect(await lentiaStockOf(2)).toBe(stock - 1);
  });

  it("la tarea programada exige su clave, cierra lo vencido y libera Lentia; un pago tardío revive el pedido", async () => {
    const call = (k?: string) => cron(new Request("https://tienda.invalid/api/tareas/tienda", { headers: k ? { authorization: `Bearer ${k}` } : {} }));
    expect((await call()).status).toBe(401); expect((await call("otra")).status).toBe(401);
    const o = opened(await buy([line(LENTIA)]));
    await run(STORE_DB, `update public.store_orders set reserved_until = now() - interval '1 hour' where id = '${o.orderId}';`);
    expect(await (await call("tarea-it")).json()).toMatchObject({ ok: true, vencidas: 1 });
    expect(await order(o.orderId)).toMatchObject({ status: "cancelled", cancel_reason: "expired" });
    expect(await one(LENTIA_DB, `select count(*) from tienda_interna.reservas where pedido_id = '${o.orderId}'`)).toBe(0);
    await notify(mp.pay(o.orderId, 42000)); expect((await order(o.orderId)).status).toBe("paid");
  });

  const lapse = async (id: string) => { await run(STORE_DB, `update public.store_orders set reserved_until = now() - interval '1 hour' where id = '${id}'; update public.stock_reservations set expires_at = now() - interval '1 hour' where order_id = '${id}';`);
    await cron(new Request("https://tienda.invalid/api/tareas/tienda", { headers: { authorization: "Bearer tarea-it" } })); };
  const waiting = (product: string) => one(STORE_DB, `select o.id from public.store_orders o join public.store_order_items i on i.order_id = o.id where i.product_id = '${product}' and o.status = 'pending_payment'`) as Promise<string>;

  it("pago tardío cuando otra persona ya compró el último marco de la tienda: se guarda, avisa y el stock no queda negativo", async () => {
    const late = await waiting(SHOP); await lapse(late); expect((await order(late)).status).toBe("cancelled");
    const o = opened(await buy([line(SHOP)])); await notify(mp.pay(o.orderId, 32000)); expect((await order(o.orderId)).status).toBe("paid");
    expect(await notify(mp.pay(late, 32000))).toBe(200);
    expect(await order(late)).toMatchObject({ status: "paid", payment_state: "aprobado" });
    expect(await sql(STORE_DB, `select kind from public.store_alerts where order_id = '${late}'`)).toEqual([{ kind: "sin_stock" }]);
    expect(await one(STORE_DB, `select on_hand from public.stock_items where product_id = '${SHOP}'`)).toBe(0);
    expect((await buy([line(SHOP)])).ok).toBe(false);
  });

  it("pago tardío cuando ya no queda el marco en Lentia: queda anotado, avisa y se puede devolver", async () => {
    const late = await waiting(LAST); await lapse(late);
    const o = opened(await buy([line(LAST)])); await notify(mp.pay(o.orderId, 42000)); const id = mp.pay(late, 42000); await notify(id);
    await lentiaSync(); await due(); await flushLentia(); await due(); await flushLentia();
    expect(await one(LENTIA_DB, `select count(*) from public.ventas where id in ('${o.orderId}', '${late}')`)).toBe(2);
    expect(await lentiaStockOf(1)).toBe(-1); // así anota Lentia una venta sin marco: falta uno por reponer
    expect(await sql(STORE_DB, `select order_id, kind from public.store_alerts where order_id in ('${o.orderId}', '${late}')`)).toHaveLength(1);
    state.store.user = ADMIN; const before = await cash();
    expect(await refundOrder({ id: crypto.randomUUID(), orderId: late, paymentId: id, amountClp: 42000, reason: "No quedaba el marco" })).toEqual({ ok: true, status: "aprobada" });
    state.store.user = null; await lentiaSync(); await due(); await flushLentia(); await due(); await flushLentia();
    expect(await order(late)).toMatchObject({ status: "cancelled", payment_state: "devuelto" }); expect((await cash()).digital).toBe(before.digital - 42000);
    expect(await lentiaStockOf(1)).toBe(0); // devolver no inventa un marco
  });

  it("devolución parcial con Lentia caída: el dinero se devuelve una vez y Lentia se pone al día después", async () => {
    const o = opened(await buy([line(LENTIA)])), id = mp.pay(o.orderId, 42000); await lentiaSync(); await notify(id); await due(); await flushLentia();
    const before = await cash(), key = crypto.randomUUID(), ask = () => refundOrder({ id: key, orderId: o.orderId, paymentId: id, amountClp: 12000, reason: "Descuento por demora" });
    state.store.user = ADMIN; state.lentia.down = true;
    expect(await ask()).toEqual({ ok: true, status: "aprobada" }); await flushLentia(); expect((await ask()).ok).toBe(true);
    expect(mp.payments.get(id)!.transaction_amount_refunded).toBe(12000); expect(await order(o.orderId)).toMatchObject({ status: "paid", payment_state: "devuelto_parcial", refunded_clp: 12000 });
    state.store.user = null; state.lentia.down = false; await lentiaSync(); await due(); await flushLentia(); await due(); await flushLentia();
    expect((await cash()).digital).toBe(before.digital - 12000);
    expect(await one(STORE_DB, `select count(*) from public.lentia_outbox where order_id = '${o.orderId}' and kind = 'devolucion' and status = 'hecho'`)).toBe(1);
    expect(await sql(STORE_DB, `select balanced from public.store_reconciliation where order_id = '${o.orderId}'`, ADMIN)).toEqual([{ balanced: true }]);
  });

  it("receta que no cabe: no abre cobro ni aparta en Lentia hasta confirmar el precio, y Lentia recibe el confirmado", async () => {
    const items = [line(LENTIA)], before = mp.preferences.size, held = () => one(LENTIA_DB, "select count(*) from tienda_interna.reservas"), was = await held();
    const o = opened(await buy(items, { rx: [{ ...low(1), od_sph: -6 } as RxInput] }));
    expect(o.payUrl).toBe(`/pedido/${o.orderId}?t=${o.token}`); expect(mp.preferences.size).toBe(before); expect(await held()).toBe(was);
    expect(await storeBackend.retry(o.orderId, o.token)).toEqual({ ok: false, error: { code: "rx_pending" } });
    const view = (await storeBackend.order(o.orderId, o.token))!; expect(view).toMatchObject({ rx_state: "por_revisar", has_prescription: true, total: 42000 }); expect(JSON.stringify(view)).not.toMatch(/sph|-6/);
    const again = opened(await buy(items, { rx: [low(1)] })); expect(again.payUrl).not.toContain("/pedido/"); // otra compra, con otra receta, sigue normal
    const admin = client(STORE_DB, { user: ADMIN, down: false }), item = String(await one(STORE_DB, `select id from public.store_order_items where order_id = '${o.orderId}'`));
    expect((await client(STORE_DB, { user: "00000000-0000-4000-8000-00000000000d", down: false }).rpc("admin_order_rx", { p_order: o.orderId })).error?.code).toBe("42501");
    expect((await admin.rpc("admin_confirm_order_rx", { p_order: o.orderId, p_expected_total: 42000, p_prices: { [item]: 45000 } })).data).toBe(49000);
    const paid = opened(await storeBackend.retry(o.orderId, o.token)); expect(paid.payUrl).not.toContain("/pedido/");
    expect([...mp.preferences.values()].at(-1)!.body).toMatchObject({ items: [{ unit_price: 49000 }], external_reference: o.orderId });
    expect(JSON.stringify([...mp.preferences.values()].at(-1)!.body)).not.toMatch(/sph|receta/i);
    await notify(mp.pay(o.orderId, 49000)); await lentiaSync(); await due(); await flushLentia();
    expect(await order(o.orderId)).toMatchObject({ status: "paid", total_clp: 49000 }); expect(await one(LENTIA_DB, `select total from public.ventas where id = '${o.orderId}'`)).toBe(49000);
  });

  it("marco sin stock conocido: no abre cobro ni aparta en Lentia hasta que ventas lo confirma", async () => {
    const items = [line(LENTIA), line(UNKNOWN)], before = mp.preferences.size, held = () => one(LENTIA_DB, "select count(*) from tienda_interna.reservas"), was = await held();
    expect((await getAvailability([UNKNOWN])).get(stockKey(UNKNOWN, null))).toBeUndefined(); // la página dice que se confirma
    const key = crypto.randomUUID(), o = opened(await buy(items, { key })), here = `/pedido/${o.orderId}?t=${o.token}`;
    expect(o.payUrl).toBe(here); expect(opened(await buy(items, { key })).payUrl).toBe(here); expect(mp.preferences.size).toBe(before); expect(await held()).toBe(was);
    expect(await storeBackend.retry(o.orderId, o.token)).toEqual({ ok: false, error: { code: "stock_pending" } });
    expect(await storeBackend.order(o.orderId, o.token)).toMatchObject({ stock_state: "por_confirmar", rx_state: "lista" });
    const ask = (user: string | null) => client(STORE_DB, { user, down: false }).rpc("admin_confirm_order_stock", { p_order: o.orderId });
    for (const user of [null, "00000000-0000-4000-8000-00000000000b"]) expect((await ask(user)).error?.code).toBe("42501");
    expect((await ask("00000000-0000-4000-8000-00000000000d")).error).toBeNull();
    expect(opened(await storeBackend.retry(o.orderId, o.token)).payUrl).not.toBe(here); expect(mp.preferences.size).toBe(before + 1); expect(Number(await held())).toBe(Number(was) + 1);
    await notify(mp.pay(o.orderId, total(items))); await lentiaSync(); await due(); await flushLentia();
    expect(await order(o.orderId)).toMatchObject({ status: "paid", stock_state: "confirmado", total_clp: 70000 }); expect(await one(LENTIA_DB, `select total from public.ventas where id = '${o.orderId}'`)).toBe(70000);
  });

  it("la pantalla y la base deciden lo mismo sobre 600 recetas al azar", async () => {
    let s = 7; const r = (n: number) => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; }, q = (max: number) => (r(max * 8 + 1) - max * 4) / 4;
    const cases = Array.from({ length: 600 }, () => { const cyl = () => (r(3) ? q(3) : null), add = r(4) ? (r(16) + 1) / 4 : null, a = cyl(), b = cyl();
      return { lens: (["basico", "antirreflejo", "filtro-azul"] as const)[r(3)], use: (["lejos", "cerca"] as const)[r(2)], v: { source: "escrita", od_sph: q(6), od_cyl: a, od_axis: a ? r(181) : null, od_add: add, oi_sph: q(6), oi_cyl: b, oi_axis: b ? r(181) : null, oi_add: add, pd: null, prism: r(10) === 0 } as RxValue }; });
    const got = await sql<{ n: number; r: string | null }[]>(STORE_DB, `select e.n::integer n, private.rx_reason(e.c ->> 'lens', e.c ->> 'use', jsonb_populate_record(null::private.order_rx, e.c -> 'v')) r from jsonb_array_elements('${JSON.stringify(cases)}'::jsonb) with ordinality e(c, n) order by e.n`);
    expect(got.map((x) => x.r)).toEqual(cases.map((c) => rxReason(c.lens, c.use, c.v, DEFAULT_RX_LIMITS)));
    expect(new Set(got.map((x) => x.r))).toEqual(new Set([null, "fuera", "prisma", "sin_adicion", "sin_limite"]));
  });

  it("sin la clave del servidor, el rol público no crea, paga ni lee la cola", async () => {
    const anon = client(STORE_DB, { user: null, down: false }), id = crypto.randomUUID();
    for (const [f, a] of [["record_store_payment", { p_secret: "x", p_order: id, p: {} }], ["claim_lentia_jobs", { p_secret: "x" }], ["expire_checkouts", { p_secret: "x" }], ["submit_order_rx", { p_secret: "x", p_order: id, p_token: "x", p_rx: [] }], ["create_checkout_order", { p_secret: "x", p_key: id, p_items: [], p_contact: {}, p_shipping: id, p_expected_total: 1, p_rx: [] }], ["store_lentia_ids", { p_secret: "x", p_products: [id] }]] as const) expect((await anon.rpc(f, a)).error?.code).toBe("42501");
  });
});
