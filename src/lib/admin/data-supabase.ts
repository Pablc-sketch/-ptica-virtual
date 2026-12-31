import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { requireStaff } from "./staff";
import { parseFrameModel, type FrameModel } from "@/lib/model3d/frame-model";
import { parseContent, type ContentVersion } from "./content";
import type { EventKind } from "./funnel";
import { publicStorageUrl } from "@/lib/catalog-adapt";
import { friendly, isMissingMigration, MissingMigration } from "./errors";
import { GLB_MAX_BYTES, inspectGlb } from "./glb";
import { type FrameSheet, readGlb, WIDTH_TOLERANCE, widthGap } from "@/lib/model3d/glb-tools";
import { createTask, downloadGlb, getBalance, getTask, meshyConnected } from "./meshy";
import { estimateCredits, parseOptions, type ModelJobStatus } from "./model-options";
import { addDays, dayKey } from "./dates";
import { refundOrder } from "./refund-bridge";
import type { Alert, AlertKind, Cash, CashRow, LentiaJob, LentiaStatus } from "./reconcile";
import { REFUND_ERROR, type Refund } from "./refunds";
import type { AdminData, LensOption, ModelJob, ModelLicense, ModelOrigin, MovementKind, Order, OrderCosts, OrderEvent, Product, Result, Settings, StockResult } from "./types";
import type { OrderStatus } from "./order-status";
import { lensLabel } from "@/lib/checkout/pricing";
import type { LensChoice, LensTreatment, OrderStock } from "@/lib/checkout/types";
import type { OrderRx, OrderRxItem, RxState } from "./order-rx";

const WORK = "modelos-trabajo", PAGE = 1000;
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

function must<T>(r: { data: T; error: PostgrestError | null }): NonNullable<T> {
  if (r.error) throw isMissingMigration(r.error.code) ? new MissingMigration() : new Error(`admin_read_failed:${r.error.code}`);
  return r.data as NonNullable<T>;
}
const done = (error: { message: string; code?: string } | null, ok: string): Result =>
  !error ? { ok } : { error: isMissingMigration(error.code) ? "Falta actualizar la base de datos para usar esto." : friendly(error) };

type PrivateRow = { note: string | null; cost_frame_clp: number | null; cost_lens_clp: number | null; cost_packaging_clp: number | null; cost_shipping_clp: number | null; cost_fee_clp: number | null; stock_result: StockResult | null };
type OrderRow = {
  id: string; created_at: string; paid_at: string | null; status: OrderStatus; product_id: string; variant_id: string | null; product_name: string; color_name: string | null;
  lens_option: LensOption | null; needs_prescription: boolean; rx_state?: RxState; stock_state?: OrderStock; quantity: number; unit_price_clp: number; total_clp: number; refunded_clp?: number | null; buyer_name: string; buyer_email: string; buyer_phone: string;
  ship_to: Order["shipTo"] | null; mp_payment_id: string | null; carrier: string | null; tracking_code: string | null; shipped_at: string | null; delivered_at: string | null;
  store_order_private: PrivateRow | PrivateRow[] | null;
};
const ORDER_SELECT = "id, created_at, paid_at, status, product_id, variant_id, product_name, color_name, lens_option, needs_prescription, rx_state, stock_state, quantity, unit_price_clp, total_clp, refunded_clp, buyer_name, buyer_email, buyer_phone, ship_to, mp_payment_id, carrier, tracking_code, shipped_at, delivered_at, store_order_private(note, cost_frame_clp, cost_lens_clp, cost_packaging_clp, cost_shipping_clp, cost_fee_clp, stock_result)";
function toOrder(r: OrderRow): Order {
  const p = one(r.store_order_private);
  return {
    id: r.id, createdAt: r.created_at, paidAt: r.paid_at, status: r.status, productId: r.product_id, variantId: r.variant_id, productName: r.product_name, colorName: r.color_name,
    lens: r.lens_option, needsRx: r.needs_prescription, rxState: r.rx_state, stockState: r.stock_state, quantity: r.quantity, unitClp: r.unit_price_clp, totalClp: r.total_clp, refundedClp: r.refunded_clp ?? 0, buyerName: r.buyer_name, buyerEmail: r.buyer_email,
    buyerPhone: r.buyer_phone, shipTo: r.ship_to ?? {}, paymentId: r.mp_payment_id, carrier: r.carrier, tracking: r.tracking_code, shippedAt: r.shipped_at, deliveredAt: r.delivered_at,
    costs: { frame: p?.cost_frame_clp ?? null, lens: p?.cost_lens_clp ?? null, packaging: p?.cost_packaging_clp ?? null, shipping: p?.cost_shipping_clp ?? null, fee: p?.cost_fee_clp ?? null },
    stockResult: p?.stock_result ?? null, note: p?.note ?? null,
  };
}
type JobRow = {
  id: string; product_id: string; origin: ModelOrigin; frame: unknown; license: ModelLicense; status: ModelJobStatus; photo_paths: string[]; options: unknown; estimated_credits: number | null; consumed_credits: number | null;
  provider_task_id: string | null; progress: number; draft_path: string | null; size_bytes: number | null; error: string | null; created_at: string; submitted_at: string | null;
};

export async function supabaseData(): Promise<AdminData> {
  const { supabase, user, role } = await requireStaff();
  const db = supabase as SupabaseClient;

  const sign = async (paths: string[], seconds: number) => {
    if (!paths.length) return new Map<string, string>();
    const { data } = await db.storage.from(WORK).createSignedUrls(paths, seconds);
    return new Map((data ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl] as const] : [])));
  };
  const frameOf = (r: JobRow, urls: Map<string, string>): FrameModel | null => { const url = r.draft_path ? urls.get(r.draft_path) : null; return r.frame && url ? parseFrameModel({ ...(r.frame as object), productId: r.product_id, glbUrl: url, sizeBytes: r.size_bytes ?? 0 }) : null; };
  const toJob = (r: JobRow, urls: Map<string, string>): ModelJob => ({
    id: r.id, productId: r.product_id, origin: r.origin, license: r.license, status: r.status, frame: frameOf(r, urls), photos: r.photo_paths.map((p) => urls.get(p) ?? ""), options: parseOptions(r.options),
    estimatedCredits: r.estimated_credits, consumedCredits: r.consumed_credits, progress: r.progress, draftUrl: r.draft_path ? urls.get(r.draft_path) ?? null : null,
    sizeBytes: r.size_bytes, error: r.error, createdAt: r.created_at, submittedAt: r.submitted_at,
  });
  const readJobs = async (id?: string): Promise<ModelJob[]> => {
    let q = db.from("model_jobs").select("*").order("created_at", { ascending: false }).limit(60);
    if (id) q = q.eq("id", id);
    const rows = must(await q.overrideTypes<JobRow[], { merge: false }>());
    const urls = await sign(rows.flatMap((r) => [...r.photo_paths, ...(r.draft_path ? [r.draft_path] : [])]), 3600);
    return rows.map((r) => toJob(r, urls));
  };
  const setJob = (id: string, status: ModelJobStatus, v: Record<string, unknown>) => db.from("model_jobs").update(v).eq("id", id).eq("status", status);

  const staff = async () => new Map((role === "admin" ? must(await db.rpc("admin_list_staff")) as { id: string; email: string; full_name: string | null }[] : []).map((m) => [m.id, m.full_name ?? m.email]));

  const data: AdminData = {
    demo: false, role,
    async money(orderId) {
      const none = { ready: false, payments: [], refunds: [] };
      if (role !== "admin") return none;
      const [p, r] = await Promise.all([db.from("store_payments").select("mp_payment_id, amount_clp, refunded_clp").eq("order_id", orderId).eq("status", "approved"), db.from("store_refunds").select("id, mp_payment_id, amount_clp, reason, status, created_at").eq("order_id", orderId).order("created_at")]);
      if (isMissingMigration(p.error?.code) || isMissingMigration(r.error?.code)) return none; // la compra con pagos registrados llega con su propia migración
      return { ready: Boolean(process.env.MP_ACCESS_TOKEN && process.env.PAYMENTS_SECRET), payments: must(p).map((x) => ({ id: x.mp_payment_id, amountClp: x.amount_clp, refundedClp: x.refunded_clp })), refunds: must(r).map((x) => ({ id: x.id, paymentId: x.mp_payment_id, amountClp: x.amount_clp, reason: x.reason, status: x.status as Refund["status"], at: x.created_at })) };
    },
    async orderRx(id) {
      if (role !== "admin") return null;
      type Item = Omit<OrderRxItem, "id" | "unitClp" | "hasFile" | "prescriptionId"> & { item_id: string; unit_price: number; file_mime: string | null; prescription_id: string | null };
      const r = await db.rpc("admin_order_rx", { p_order: id });
      if (isMissingMigration(r.error?.code)) return null;
      const d = must(r) as { state: RxState; message: string | null; total_before: number | null; open_until: string | null; items: Item[]; log: { action: string; at: string; actor: string | null }[] } | null;
      if (!d) return null;
      const names = await staff();
      return { state: d.state, message: d.message, totalBeforeClp: d.total_before, openUntil: d.open_until, log: d.log.map((l) => ({ action: l.action, at: l.at, who: l.actor ? names.get(l.actor) ?? null : null })),
        items: d.items.map((i) => ({ id: i.item_id, name: i.name, color: i.color, lens: i.lens, use: i.use, quantity: i.quantity, unitClp: i.unit_price, source: i.source, reason: i.reason, prism: !!i.prism, pd: i.pd, hasFile: !!i.file_mime, prescriptionId: i.prescription_id, od: i.od, oi: i.oi })) } satisfies OrderRx;
    },
    async orderRxFile(id) {
      if (role !== "admin") return null;
      const { data: f, error } = await db.rpc("admin_order_rx_file", { p_item: id });
      return error || !f ? null : { mime: (f as { mime: string }).mime, bytes: Buffer.from((f as { data: string }).data, "base64") };
    },
    async confirmRx(i) { const { error } = await db.rpc("admin_confirm_order_rx", { p_order: i.orderId, p_expected_total: i.expectedTotalClp, p_prices: i.prices }); return done(error, "Precio confirmado. Ya se puede pagar"); },
    async askRx(id, message) { const { error } = await db.rpc("admin_ask_order_rx", { p_order: id, p_message: message }); return done(error, "Se pidió otra receta"); },
    async confirmStock(id) { const { error } = await db.rpc("admin_confirm_order_stock", { p_order: id }); return done(error, "Marco confirmado"); },
    async refund(i) {
      if (role !== "admin") return { error: REFUND_ERROR.not_admin };
      const r = await refundOrder(i);
      return r.ok ? { ok: r.status === "aprobada" ? "Dinero devuelto" : "Devolución enviada a Mercado Pago" } : { error: REFUND_ERROR[r.reason] };
    },
    async cash(from, to) {
      const none: Cash = { ready: false, rows: [], alerts: [], queue: [] };
      if (role !== "admin") return none;
      const rows: CashRow[] = [];
      // Un día de margen a cada lado: la base guarda la hora universal y el período se corta con la hora de Chile.
      const since = `${addDays(from, -1)}T00:00:00Z`, until = `${addDays(to, 2)}T00:00:00Z`;
      type View = { order_id: string; paid_at: string; status: OrderStatus; total_clp: number; iva_included_clp: number; charged_clp: number; refunded_clp: number; fee_clp: number | null; net_clp: number | null; lentia_status: LentiaStatus | null; lentia_folio: string | null };
      for (let at = 0; ; at += PAGE) {
        const q = await db.from("store_reconciliation").select("order_id, paid_at, status, total_clp, iva_included_clp, charged_clp, refunded_clp, fee_clp, net_clp, lentia_status, lentia_folio").gte("paid_at", since).lt("paid_at", until).order("paid_at", { ascending: false }).order("order_id").range(at, at + PAGE - 1).overrideTypes<View[], { merge: false }>();
        if (isMissingMigration(q.error?.code)) return none;
        const page = must(q), said = new Map<string, number>();
        for (let i = 0; i < page.length; i += 100) for (const o of must(await db.from("store_orders").select("id, refunded_clp").in("id", page.slice(i, i + 100).map((r) => r.order_id)))) said.set(o.id, o.refunded_clp ?? 0);
        for (const r of page) { const day = dayKey(r.paid_at); if (day >= from && day <= to) rows.push({ orderId: r.order_id, paidAt: r.paid_at, status: r.status, totalClp: r.total_clp, ivaClp: r.iva_included_clp, chargedClp: r.charged_clp, refundedClp: r.refunded_clp, feeClp: r.fee_clp, netClp: r.net_clp, orderRefundedClp: said.get(r.order_id) ?? 0, lentia: r.lentia_status, folio: r.lentia_folio }); }
        if (page.length < PAGE) break;
      }
      const cols = "id, order_id, kind, detail, created_at, resolved_at, resolved_by";
      const [open, closed, queue, names] = await Promise.all([
        db.from("store_alerts").select(cols).is("resolved_at", null).order("id").limit(500), db.from("store_alerts").select(cols).not("resolved_at", "is", null).order("resolved_at", { ascending: false }).limit(20),
        db.from("lentia_outbox").select("id, order_id, kind, status, attempts, last_error, next_attempt_at").neq("status", "hecho").order("id").limit(200), staff(),
      ]);
      return {
        ready: true, rows,
        alerts: [...must(open), ...must(closed)].map((a): Alert => ({ id: a.id, orderId: a.order_id, kind: a.kind as AlertKind, detail: a.detail, at: a.created_at, resolvedAt: a.resolved_at, resolvedBy: names.get(a.resolved_by) ?? null })),
        queue: must(queue).map((j): LentiaJob => ({ id: j.id, orderId: j.order_id, kind: j.kind, status: j.status, attempts: j.attempts, error: j.last_error, nextAt: j.next_attempt_at })),
      };
    },
    async openAlerts() {
      if (role !== "admin") return 0;
      const { count, error } = await db.from("store_alerts").select("id", { count: "exact", head: true }).is("resolved_at", null);
      if (error) { if (!isMissingMigration(error.code) && error.code) throw new Error(`admin_read_failed:${error.code}`); return 0; } // sin la migración de pagos no hay avisos que contar
      return count ?? 0;
    },
    async resolveAlert(id) { const { error } = await db.rpc("admin_resolve_alert", { p_alert: id }); return done(error, "Aviso cerrado"); },
    async retryLentia(id) { const { error } = await db.rpc("admin_retry_lentia", { p_id: id }); return done(error, "Se enviará otra vez a Lentia"); },
    async content() {
      const rows = must(await db.from("site_content").select("id, status, body, created_by, created_at, updated_at, published_at").order("id", { ascending: false }).limit(30));
      const names = await staff();
      const all = rows.flatMap((r): ContentVersion[] => { const body = parseContent(r.body); return body ? [{ id: r.id, status: r.status, body, createdAt: r.updated_at, publishedAt: r.published_at, by: names.get(r.created_by) ?? null }] : []; });
      return { published: all.find((v) => v.status === "publicado") ?? null, draft: all.find((v) => v.status === "borrador") ?? null, history: all.filter((v) => v.status === "anterior").slice(0, 20) };
    },
    async pickable() { return (await data.products()).filter((p) => p.status === "published").map((p) => ({ slug: p.slug, name: p.name, image: p.image, priceClp: p.pairPriceClp, colors: p.variants.map((v) => ({ name: v.name, image: v.image })) })); },
    async library() {
      type Row = { path: string; alt: string | null; kind: string; products: { name: string } | { name: string }[] | null };
      return must(await db.from("product_images").select("path, alt, kind, products(name)").order("position").limit(600).overrideTypes<Row[], { merge: false }>())
        .map((r) => ({ src: publicStorageUrl("product-images", r.path), alt: r.alt ?? "", staged: /^imagen ambientada/i.test(r.alt ?? ""), frame: one(r.products)?.name ?? "Marco" }));
    },
    async saveDraft(body) { const { error } = await db.rpc("admin_save_content", { p_body: body }); return done(error, "Borrador guardado"); },
    async publishDraft() { const { error } = await db.rpc("admin_publish_content", { p_version: null }); return done(error, "Publicado en la tienda"); },
    async discardDraft() { const { error } = await db.rpc("admin_discard_content"); return done(error, "Borrador descartado"); },
    async restoreContent(id) { const { error } = await db.rpc("admin_publish_content", { p_version: id }); return done(error, `Se volvió a la versión ${id}`); },
    async seo() { return must(await db.from("product_seo").select("product_id, title, description, sort_order, tags").limit(1000)).map((r) => ({ productId: r.product_id, title: r.title, description: r.description, sortOrder: r.sort_order, tags: r.tags })); },
    async saveSeo(id, i) { const { error } = await db.from("product_seo").upsert({ product_id: id, title: i.title, description: i.description, sort_order: i.sortOrder, tags: i.tags }); return done(error, "Guardado"); },
    async members() { return (must(await db.rpc("admin_list_staff")) as { id: string; email: string; full_name: string | null; role: "admin" | "ventas"; created_at: string }[]).map((m) => ({ id: m.id, email: m.email, name: m.full_name, role: m.role, since: m.created_at, you: m.id === user.id })); },
    async setRole(email, r) { const { error } = await db.rpc("admin_set_role", { p_email: email, p_role: r }); return done(error, "Permiso actualizado"); },
    async audit(limit = 100) {
      const rows = must(await db.from("admin_audit").select("id, at, actor_id, table_name, action, subject, changes").order("id", { ascending: false }).limit(limit));
      const names = await staff();
      return rows.map((r) => ({ id: r.id, at: r.at, who: names.get(r.actor_id) ?? null, table: r.table_name, action: r.action, subject: r.subject ?? "", changes: r.changes }));
    },
    async events(from, to) { return (must(await db.rpc("admin_visits", { p_from: from, p_to: to })) as { day: string; kind: string; product_id: string | null; people: number }[]).map((r) => ({ day: r.day, kind: r.kind as EventKind, productId: r.product_id, people: Number(r.people) })); },
    async orders(since) {
      const out: Order[] = [];
      for (let from = 0; ; from += PAGE) {
        let q = db.from("store_orders").select(ORDER_SELECT).order("created_at", { ascending: false }).order("id").range(from, from + PAGE - 1);
        if (since) q = q.or(`created_at.gte.${since},paid_at.gte.${since}`);
        const rows = must(await q.overrideTypes<OrderRow[], { merge: false }>());
        out.push(...rows.map(toOrder));
        if (rows.length < PAGE) return out;
      }
    },
    async order(id) {
      const row = must(await db.from("store_orders").select(ORDER_SELECT).eq("id", id).maybeSingle().overrideTypes<OrderRow, { merge: false }>()) as OrderRow | null;
      if (!row) return null;
      const [ev, vp, pp, li] = await Promise.all([
        db.from("store_order_events").select("id, from_status, to_status, note, actor_id, created_at").eq("order_id", id).order("created_at"),
        row.variant_id ? db.from("product_variant_procurement").select("supplier_code, color_code, confirmed").eq("variant_id", row.variant_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
        db.from("product_procurement").select("supplier_code, color_code, confirmed").eq("product_id", row.product_id).maybeSingle(),
        db.from("store_order_items").select("product_name, color_name, kind, lens_option, rx_use, quantity, line_total_clp, stock_owner").eq("order_id", id).order("position"),
      ]);
      type Line = { product_name: string; color_name: string | null; kind: LensChoice["kind"]; lens_option: LensTreatment | null; rx_use: "lejos" | "cerca" | null; quantity: number; line_total_clp: number; stock_owner: string };
      const s = vp.data ?? pp.data;
      return {
        order: toOrder(row),
        events: must(ev).map((e): OrderEvent => ({ id: e.id, from: e.from_status, to: e.to_status, note: e.note, byPayment: e.actor_id === null, createdAt: e.created_at })),
        supplier: s ? { supplierCode: s.supplier_code, colorCode: s.color_code, confirmed: s.confirmed } : null,
        lines: ((li.data ?? []) as Line[]).map((l) => ({ name: l.product_name, color: l.color_name, lens: lensLabel(l.kind, l.lens_option, l.rx_use), quantity: l.quantity, totalClp: l.line_total_clp, unknownStock: l.stock_owner === "a_pedido" })),
      };
    },
    async products() {
      type Row = {
        id: string; slug: string; name: string; status: Product["status"]; use: Product["use"]; is_sample: boolean; pair_base_price_clp: number | null; price_clp: number | null; lens_width_mm: number | null; bridge_mm: number | null; temple_mm: number | null;
        product_images: { path: string; position: number; variant_id: string | null; view: string }[]; product_variants: { id: string; color_name: string; color_hex: string; color_hex_2: string | null; position: number }[];
        product_models: { glb_path: string; verified: boolean; variant_id: string | null; origin: ModelOrigin; license: ModelLicense; size_bytes: number | null }[] | null; product_costs: { frame_cost_clp: number } | null;
      };
      const rows = must(await db.from("products").select("id, slug, name, status, use, is_sample, pair_base_price_clp, price_clp, product_images(path, position, variant_id, view), lens_width_mm, bridge_mm, temple_mm, product_variants(id, color_name, color_hex, color_hex_2, position), product_models(glb_path, verified, variant_id, origin, license, size_bytes), product_costs(frame_cost_clp)").order("name").limit(1000).overrideTypes<Row[], { merge: false }>());
      return rows.map((r): Product => {
        const imgs = [...r.product_images].sort((a, b) => a.position - b.position), img = (v: string | null) => { const i = imgs.find((x) => (v ? x.variant_id === v : true) && x.view === "front"); return i ? publicStorageUrl("product-images", i.path) : null; };
        const list = r.product_models ?? [], m = list.find((x) => x.verified) ?? list[0] ?? null, c = one(r.product_costs);
        return {
          id: r.id, slug: r.slug, name: r.name, status: r.status, use: r.use, isSample: r.is_sample, pairPriceClp: r.pair_base_price_clp, framePriceClp: r.price_clp, frameCostClp: c?.frame_cost_clp ?? null, image: img(null), mm: { lensWidth: r.lens_width_mm, bridge: r.bridge_mm, temple: r.temple_mm },
          variants: [...r.product_variants].sort((a, b) => a.position - b.position).map((v) => ({ id: v.id, name: v.color_name, hex: v.color_hex, hex2: v.color_hex_2, image: img(v.id) })),
          model: m ? { verified: m.verified, url: publicStorageUrl("product-models", m.glb_path), origin: m.origin, license: m.license, sizeBytes: m.size_bytes } : null,
        };
      });
    },
    async stock() {
      return must(await db.from("stock_items").select("id, product_id, variant_id, on_hand, min_stock").limit(1000)).map((r) => ({ id: r.id, productId: r.product_id, variantId: r.variant_id, onHand: r.on_hand, minStock: r.min_stock }));
    },
    async movements(itemId, limit = 100) {
      let q = db.from("stock_movements").select("id, stock_item_id, kind, delta, balance_after, reason, order_id, created_at").order("id", { ascending: false }).limit(limit);
      if (itemId) q = q.eq("stock_item_id", itemId);
      return must(await q).map((r) => ({ id: r.id, itemId: r.stock_item_id, kind: r.kind as MovementKind, delta: r.delta, balance: r.balance_after, reason: r.reason, orderId: r.order_id, createdAt: r.created_at }));
    },
    async settings() {
      const r = must(await db.from("store_settings").select("*").eq("id", 1).single());
      return { lensBasico: r.cost_lens_basico, lensAntirreflejo: r.cost_lens_antirreflejo, lensFiltroAzul: r.cost_lens_filtro_azul, packaging: r.cost_packaging, shipping: r.cost_shipping, feeBp: r.payment_fee_bp, creditCap: r.model3d_credit_cap, creditClp: r.model3d_credit_clp };
    },
    jobs: () => readJobs(),
    job: async (id) => (await readJobs(id))[0] ?? null,
    async pending() {
      const [rx, q, d] = await Promise.all([
        db.from("prescriptions").select("id", { count: "exact", head: true }).in("status", ["pending", "in_review"]),
        db.from("quotes").select("id", { count: "exact", head: true }).eq("status", "new"),
        db.from("products").select("id", { count: "exact", head: true }).eq("status", "draft"),
      ]);
      if (rx.error || q.error || d.error) throw new Error("admin_read_failed:counts");
      return { prescriptions: rx.count ?? 0, quotes: q.count ?? 0, drafts: d.count ?? 0 };
    },

    async moveOrder(i) {
      const { error } = await db.rpc("admin_move_order", { p_order: i.id, p_expected: i.expected, p_to: i.to, p_note: i.note, p_carrier: i.carrier, p_tracking: i.tracking });
      return done(error, "Pedido actualizado");
    },
    async saveOrderPrivate(id, { note, costs: c }: { note: string | null; costs: OrderCosts }) {
      const { error } = await db.from("store_order_private").upsert({ order_id: id, note, cost_frame_clp: c.frame, cost_lens_clp: c.lens, cost_packaging_clp: c.packaging, cost_shipping_clp: c.shipping, cost_fee_clp: c.fee });
      return done(error, "Guardado");
    },
    async moveStock(i) {
      const { error } = await db.rpc("admin_move_stock", { p_product: i.productId, p_variant: i.variantId, p_kind: i.kind, p_quantity: i.quantity, p_reason: i.reason, p_request: i.requestId });
      return done(error, "Stock actualizado");
    },
    async setMinStock(id, min) { const { error } = await db.rpc("admin_set_min_stock", { p_item: id, p_min: min }); return done(error, "Aviso actualizado"); },
    async saveSettings(s: Settings) {
      const { error } = await db.from("store_settings").update({ cost_lens_basico: s.lensBasico, cost_lens_antirreflejo: s.lensAntirreflejo, cost_lens_filtro_azul: s.lensFiltroAzul, cost_packaging: s.packaging, cost_shipping: s.shipping, payment_fee_bp: s.feeBp, model3d_credit_cap: s.creditCap, model3d_credit_clp: s.creditClp }).eq("id", 1);
      return done(error, "Costos guardados");
    },
    async savePrice(id, i) {
      const { error } = await db.from("products").update({ pair_base_price_clp: i.pairPriceClp }).eq("id", id);
      if (error) return done(error, "");
      if (i.frameCostClp === null) return { ok: "Precio guardado" };
      const r = await db.from("product_costs").upsert({ product_id: id, frame_cost_clp: i.frameCostClp });
      return r.error ? { error: "El precio se guardó, pero el costo no. Prueba otra vez." } : { ok: "Precio guardado" };
    },

    async createJob(i) {
      if (i.origin !== "fotos") {
        // El archivo ya está en el bucket privado: se valida en el servidor antes de poder aprobarlo.
        const { data, error } = await db.storage.from(WORK).download(i.draftPath ?? "");
        if (error || !data || data.size > GLB_MAX_BYTES) return { error: "No se pudo leer el modelo subido." };
        try {
          const bytes = new Uint8Array(await data.arrayBuffer()); inspectGlb(bytes);
          if (i.frame && Math.abs(widthGap(readGlb(bytes).json, i.frame.mm)) > WIDTH_TOLERANCE) throw new Error("El ancho del archivo no calza con el ancho total que escribiste.");
        } catch (e) { await db.storage.from(WORK).remove([i.draftPath!]); return { error: e instanceof Error ? e.message : "El modelo está dañado." }; }
      }
      const { error } = await db.from("model_jobs").insert({
        id: i.id, product_id: i.productId, origin: i.origin, license: i.license, options: i.options, photo_paths: i.photos, frame: i.frame ?? null, draft_path: i.draftPath, size_bytes: i.sizeBytes,
        status: i.origin === "fotos" ? "borrador" : "revision", estimated_credits: i.origin !== "fotos" ? null : estimateCredits(i.options),
      });
      return { ...done(error, i.origin !== "fotos" ? "Modelo listo para revisar" : "Fotos listas"), id: i.id };
    },
    async submitJob(id, credits) {
      if (!meshyConnected()) return { error: "Falta conectar Meshy. Mientras tanto puedes subir un archivo GLB." };
      const { data: row, error: readError } = await db.from("model_jobs").select("photo_paths, options, estimated_credits").eq("id", id).maybeSingle();
      if (readError || !row) return done(readError ?? { message: "not_found" }, "");
      const options = parseOptions(row.options);
      if (row.estimated_credits !== credits || estimateCredits(options) !== credits) return { error: "El costo cambió. Revísalo y confirma otra vez." };
      const urls = await sign(row.photo_paths, 6 * 3600), photos = (row.photo_paths as string[]).map((p) => urls.get(p));
      if (photos.some((p) => !p)) return { error: "No se pudieron leer las fotos. Súbelas otra vez." };
      const { data: claimed, error } = await db.rpc("admin_claim_model_job", { p_job: id, p_credits: credits });
      if (error) return done(error, "");
      if (!claimed) return { error: friendly(new Error("already_sent")) };
      const r = await createTask(photos as string[], options);
      if (r.kind === "refused") { await setJob(id, "enviando", { status: "fallido", consumed_credits: 0, error: r.message }); return { error: r.message }; }
      if (r.kind === "unknown") { await setJob(id, "enviando", { status: "incierto", error: "No llegó respuesta de Meshy. Mira en tu cuenta si se creó antes de repetirlo." }); return { error: "No llegó respuesta de Meshy. Revisa tu cuenta antes de repetirlo, para no pagar dos veces." }; }
      const saved = await setJob(id, "enviando", { status: "generando", provider_task_id: r.taskId });
      return saved.error ? { error: "Meshy lo está generando, pero no se guardó el número del trabajo. Búscalo en tu cuenta de Meshy." } : { ok: "Generando" };
    },
    async refreshJob(id) {
      const { data: row } = await db.from("model_jobs").select("status, provider_task_id, product_id").eq("id", id).maybeSingle();
      if (row?.status === "generando" && row.provider_task_id && meshyConnected()) {
        const t = await getTask(row.provider_task_id);
        if (t.kind === "working") await setJob(id, "generando", { progress: t.progress });
        if (t.kind === "failed") await setJob(id, "generando", { status: "fallido", consumed_credits: 0, error: t.message });
        if (t.kind === "done") {
          try {
            const glb = await downloadGlb(t.glbUrl), path = `${row.product_id}/${id}.glb`;
            const up = await db.storage.from(WORK).upload(path, glb, { contentType: "model/gltf-binary", upsert: true });
            if (!up.error) await setJob(id, "generando", { status: "revision", progress: 100, draft_path: path, size_bytes: glb.byteLength, consumed_credits: t.credits, error: null });
          } catch (e) { await setJob(id, "generando", { error: `${e instanceof Error ? e.message : "No se pudo descargar el modelo."} Sigue disponible en Meshy por 3 días.` }); }
        }
      }
      return (await readJobs(id))[0] ?? null;
    },
    async reviewJob(id, approve, checked) {
      const { data: j } = await db.from("model_jobs").select("product_id, draft_path, origin, license, size_bytes, status, frame").eq("id", id).maybeSingle();
      if (!j || j.status !== "revision" || !j.draft_path) return { error: friendly(new Error("not_ready")) };
      if (approve) {
        const path = `${j.product_id}/${id}.glb`;
        const file = await db.storage.from(WORK).download(j.draft_path);
        if (file.error || !file.data) return { error: "No se pudo leer el modelo." };
        const up = await db.storage.from("product-models").upload(path, file.data, { contentType: "model/gltf-binary", upsert: true });
        if (up.error) return { error: "No se pudo copiar el modelo a la tienda." };
        const frame = j.frame as Partial<FrameSheet> | null;
        if (checked && (!frame || frame.assumed?.length)) return { error: "No puede quedar comprobado mientras falten medidas o haya partes supuestas." };
        const { error } = await db.from("product_models").upsert({ product_id: j.product_id, variant_id: frame?.variantId ?? null, frame, accuracy: checked ? "comprobado" : "referencial", glb_path: path, size_bytes: j.size_bytes, verified: true, verified_at: new Date().toISOString(), origin: j.origin, license: j.license, job_id: id }, { onConflict: "product_id,variant_id" });
        if (error) return done(error, "");
      }
      const { error } = await setJob(id, "revision", { status: approve ? "aprobado" : "rechazado", reviewed_at: new Date().toISOString() });
      return done(error, approve ? "Modelo aprobado" : "Modelo rechazado");
    },
    async generator() {
      const connected = meshyConnected();
      const rows = must(await db.from("model_jobs").select("submitted_at, estimated_credits, consumed_credits").not("submitted_at", "is", null).order("submitted_at", { ascending: false }).limit(1000));
      const month = dayKey(new Date()).slice(0, 7);
      const usedThisMonth = rows.filter((r) => dayKey(r.submitted_at!).startsWith(month)).reduce((a, r) => a + (r.consumed_credits ?? r.estimated_credits ?? 0), 0);
      const balance = connected ? await getBalance() : null;
      return { connected, simulated: false, balance, usedThisMonth, problem: connected && balance === null ? "Meshy no respondió o la clave no sirve." : null };
    },
  };
  return data;
}
