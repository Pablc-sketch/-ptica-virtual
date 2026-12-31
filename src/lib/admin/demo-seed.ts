import { feeFor } from "./analytics";
import type { OrderStatus } from "./order-status";
import { DEFAULT_OPTIONS } from "./model-options";
import riviera from "../../../public/models/cat-eye-ambar.json";
import manhattan from "../../../public/models/optico-manhattan.json";
import perla from "../../../public/models/optico-perla.json";
import riva from "../../../public/models/sol-riva.json";
import { parseFrameModel } from "@/lib/model3d/frame-model";
import type { OrderRx } from "./order-rx";
import type { LensOption, ModelJob, Movement, Order, Product, Settings, StockItem } from "./types";

// DATOS INVENTADOS para la versión de prueba. Los nombres y fotos de marcos son los que ya muestra la tienda;
// pedidos, personas, costos y stock no existen.
const uuid = (group: string, n: number) => `${group}-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const productId = (i: number) => uuid("aaaa0000", i);
export const variantId = (p: number, v: number) => uuid("bbbb0000", p * 100 + v);
export const orderId = (i: number) => uuid("dddd0000", i);
export const stockId = (p: number, v: number) => uuid("eeee0000", p * 100 + v);

type Seed = [name: string, use: "optical" | "solar", cost: number | null, colors: [name: string, hex: string, hex2: string | null, image: string, stock: number | null, min: number][]];
const S = "/products/sol-", O = "/products/optico-";
export const FRAMES: Seed[] = [
  ["Riva", "solar", 6200, [["Dorado con ámbar", "#c9a14a", "#d98b2b", `${S}riva-dorado-con-ambar-frente.webp`, 4, 2], ["Negro", "#1d1d1f", null, `${S}riva-negro-frente.webp`, 1, 2], ["Plateado con celeste", "#c3c7cb", "#8fc1dc", `${S}riva-plateado-con-celeste-frente.webp`, 0, 1], ["Plateado con gris", "#c3c7cb", "#6d7276", `${S}riva-plateado-con-gris-frente.webp`, 3, 1]]],
  ["Brera", "optical", 5300, [["Mosaico azul", "#2f4f8a", "#1d1d1f", "/products/mosaico.webp", 5, 2]]],
  ["Sicilia", "solar", 7100, [["Dorado con negro", "#c9a14a", "#1d1d1f", `${S}sicilia-dorado-con-negro-frente.webp`, 2, 2], ["Dorado con rosa", "#c9a14a", "#e0a3ab", `${S}sicilia-dorado-con-rosa-frente.webp`, null, 1], ["Dorado con verde", "#c9a14a", "#4e6b52", `${S}sicilia-dorado-con-verde-frente.webp`, 3, 1]]],
  ["Brooklyn", "solar", 6800, [["Dorado con café", "#c9a14a", "#6b4530", `${S}brooklyn-dorado-con-cafe-frente.webp`, 0, 1], ["Plateado con negro", "#c3c7cb", "#1d1d1f", `${S}brooklyn-plateado-con-negro-frente.webp`, 6, 2]]],
  ["Amalfi", "solar", 5900, [["Dorado con café", "#c9a14a", "#6b4530", `${S}amalfi-dorado-con-cafe-frente.webp`, 2, 1], ["Plateado con gris", "#c3c7cb", "#6d7276", `${S}amalfi-plateado-con-gris-frente.webp`, null, 1]]],
  ["Oslo", "optical", 5200, [["Negro", "#1d1d1f", null, `${O}oslo-negro.webp`, 7, 2], ["Lila translúcido", "#b9a3cf", null, `${O}oslo-lila-translucido.webp`, 2, 2]]],
  ["Bauhaus", "optical", 5600, [["Dorado", "#c9a14a", null, `${O}bauhaus-dorado.webp`, 3, 1], ["Dorado rosa", "#cf9a86", null, `${O}bauhaus-dorado-rosa.webp`, 1, 1]]],
  ["Perla", "optical", 4900, [["Cristal nacarado", "#e8e4df", null, `${O}perla-cristal-nacarado.webp`, 4, 1], ["Fucsia nacarado", "#c94f86", null, `${O}perla-fucsia-nacarado.webp`, null, 1]]],
  ["Manhattan", "optical", null, [["Negro con plateado", "#1d1d1f", "#c3c7cb", `${O}manhattan-negro-con-plateado.webp`, null, 1], ["Azul noche con dorado", "#1b2347", "#c9a14a", `${O}manhattan-azul-noche-con-dorado.webp`, 3, 1]]],
  ["Kensington", "optical", 5400, [["Azul", "#2f4a78", null, `${O}kensington-azul.webp`, 2, 1]]],
  ["Riviera", "optical", 4800, []],
];
const SLUG: Record<string, string> = { Riviera: "cat-eye-ambar", Brera: "cat-eye-mosaico" };
export const SETTINGS: Settings = { lensBasico: 3000, lensAntirreflejo: 4000, lensFiltroAzul: 7000, packaging: 500, shipping: 4600, feeBp: 380, creditCap: 100, creditClp: 20 };
const RIVIERA = parseFrameModel(riviera)!;
/** Hechos en Blender desde las fotos de la tienda, con medidas supuestas: quedan por revisar. [marco, lugar en FRAMES, fotos] */
const MADE = [[manhattan, 8, ["optico-manhattan-azul-noche-con-dorado", "ctx-optico-manhattan-1"]], [perla, 7, ["optico-perla-fucsia-nacarado", "optico-perla-amarillo-nacarado", "ctx-optico-perla-1"]], [riva, 0, ["sol-riva-plateado-con-celeste-frente", "sol-riva-plateado-con-celeste-posterior"]]] as const;
const EXTRA: Record<LensOption, number> = { basico: 0, antirreflejo: 10_000, "filtro-azul": 20_000 };
const COMUNAS: [string, string][] = [["Quilicura", "Metropolitana"], ["Maipú", "Metropolitana"], ["Santiago", "Metropolitana"], ["Puente Alto", "Metropolitana"], ["Viña del Mar", "Valparaíso"], ["Quilpué", "Valparaíso"], ["Rancagua", "O'Higgins"], ["Concepción", "Biobío"], ["La Serena", "Coquimbo"]];

export function products(): Product[] {
  return FRAMES.map(([name, use, cost, colors], i) => ({
    id: productId(i), slug: SLUG[name] ?? `${use === "solar" ? "sol" : "optico"}-${name.toLowerCase()}`, name, use, status: "published", isSample: true, pairPriceClp: 28_000, framePriceClp: null, frameCostClp: cost,
    image: colors[0]?.[3] ?? "/products/ambar.webp", model: null,
    mm: name === "Riviera" ? { lensWidth: 53, bridge: 16, temple: 144 } : { lensWidth: null, bridge: null, temple: null },
    variants: colors.map(([n, hex, hex2, image], v) => ({ id: variantId(i, v), name: n, hex, hex2, image })),
  }));
}

/** Generador con semilla fija: los mismos pedidos en cada visita, solo se corren con la fecha. */
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296; };
}
const DAY = 86_400_000;

export function orders(now: Date): Order[] {
  const r = rng(2026), out: Order[] = [];
  const at = (daysAgo: number, hours: number) => new Date(now.getTime() - daysAgo * DAY - hours * 3_600_000).toISOString();
  let day = 0, i = 0;
  while (day < 420) {
    // Más ventas en lo reciente que hace un año.
    day += Math.max(0, Math.round((0.3 + day / 160) * (0.4 + r() * 1.8)));
    const p = Math.min(FRAMES.length - 1, Math.floor(r() ** 1.6 * FRAMES.length));
    const [name, use, cost, colors] = FRAMES[p];
    const v = colors.length ? Math.floor(r() * colors.length) : -1;
    const roll = r();
    const lens: LensOption | null = use === "solar" ? null : roll < 0.25 ? "basico" : roll < 0.8 ? "antirreflejo" : "filtro-azul";
    const quantity = r() < 0.07 ? 2 : 1;
    const unit = 28_000 + (lens ? EXTRA[lens] : 0), total = unit * quantity;
    const fate = r();
    let status: OrderStatus = fate < 0.07 ? "rejected" : fate < 0.12 ? "cancelled" : day > 9 ? "delivered" : day > 5 ? "shipped" : day > 2 ? "ordered" : "paid";
    if (i === 1) status = "pending_payment";
    const unpaid = status === "pending_payment" || status === "rejected" || status === "cancelled";
    const hour = 1 + r() * 9, travel = 3 + Math.floor(r() * 4), delivered = travel + 1 + Math.floor(r() * 3);
    const shipped = status === "shipped" || status === "delivered";
    const person = 1 + Math.floor(r() * 90), [comuna, region] = COMUNAS[Math.floor(r() ** 1.3 * COMUNAS.length)];
    const buyerPhone = `+56 9 0000 ${String(person).padStart(4, "0")}`, buyerName = `Cliente de ejemplo ${person}`;
    const perLens = lens === "basico" ? SETTINGS.lensBasico! : lens === "antirreflejo" ? SETTINGS.lensAntirreflejo! : lens ? SETTINGS.lensFiltroAzul! : 0;
    const stock = v >= 0 ? colors[v][4] : null;
    out.push({
      id: orderId(i), createdAt: at(day, hour + 0.2), paidAt: unpaid ? null : at(day, hour), status,
      productId: productId(p), variantId: v >= 0 ? variantId(p, v) : null, productName: name, colorName: v >= 0 ? colors[v][0] : null,
      lens, needsRx: use === "optical", quantity, unitClp: unit, totalClp: total,
      buyerName, buyerEmail: `cliente${person}@example.com`, buyerPhone,
      shipTo: { recipient: buyerName, phone: buyerPhone, region, comuna, street: "Calle de ejemplo", street_number: String(100 + person), unit: null, notes: null },
      paymentId: unpaid ? null : `EJEMPLO-${1000 + i}`, carrier: shipped ? (r() < 0.6 ? "Starken" : "Chilexpress") : null, tracking: shipped ? `EJ-${20000 + i}` : null,
      shippedAt: shipped ? at(Math.max(0, day - travel), hour) : null, deliveredAt: status === "delivered" ? at(Math.max(0, day - delivered), hour) : null,
      costs: unpaid ? { frame: null, lens: null, packaging: null, shipping: null, fee: null }
        : { frame: cost === null ? null : cost * quantity, lens: perLens * quantity, packaging: SETTINGS.packaging, shipping: SETTINGS.shipping, fee: feeFor(total, SETTINGS.feeBp!) },
      stockResult: unpaid ? null : stock === null ? "sin_control" : "descontado", note: null,
    });
    i++;
  }
  return out;
}

export function stock(): StockItem[] {
  return FRAMES.flatMap(([, , , colors], p) => colors.flatMap((c, v) => (c[4] === null ? [] : [{ id: stockId(p, v), productId: productId(p), variantId: variantId(p, v), onHand: c[4], minStock: c[5] }])));
}

/** Historial coherente con el saldo: una entrada inicial y las ventas de los últimos 45 días. */
export function movements(now: Date, all: Order[]): Movement[] {
  const out: Movement[] = [];
  let id = 1;
  for (const item of stock()) {
    const sold = all.filter((o) => o.variantId === item.variantId && o.paidAt && now.getTime() - Date.parse(o.paidAt) < 45 * DAY).sort((a, b) => a.paidAt!.localeCompare(b.paidAt!));
    let balance = item.onHand + sold.reduce((a, o) => a + o.quantity, 0);
    if (balance > 0) out.push({ id: id++, itemId: item.id, kind: "entrada", delta: balance, balance, reason: "Compra a la importadora", orderId: null, createdAt: new Date(now.getTime() - 46 * DAY).toISOString() });
    for (const o of sold) { balance -= o.quantity; out.push({ id: id++, itemId: item.id, kind: "venta", delta: -o.quantity, balance, reason: null, orderId: o.id, createdAt: o.paidAt! }); }
  }
  return out;
}

export function jobs(now: Date): ModelJob[] {
  const ago = (d: number) => new Date(now.getTime() - d * DAY).toISOString();
  return [
    // Este modelo sí es de un marco de la tienda: hecho en Blender a partir de sus fotos y de sus medidas 53-16-144.
    { id: uuid("ffff0000", 1), productId: productId(10), origin: "blender", license: "propia", status: "revision", photos: ["/products/ambar.webp", "/products/tryon-ambar.webp", "/products/riviera-ambiente.webp", "/products/riviera-cerrado.webp"], options: DEFAULT_OPTIONS, estimatedCredits: null, consumedCredits: null, progress: 100, draftUrl: RIVIERA.glbUrl, frame: RIVIERA, sizeBytes: RIVIERA.sizeBytes, error: null, createdAt: ago(0), submittedAt: null },
    ...MADE.map(([raw, p, photos], i): ModelJob => { const frame = parseFrameModel(raw)!; return { id: uuid("ffff0000", 3 + i), productId: productId(p), origin: "blender", license: "propia", status: "revision", photos: photos.map((f) => `/products/${f}.webp`), options: DEFAULT_OPTIONS, estimatedCredits: null, consumedCredits: null, progress: 100, draftUrl: frame.glbUrl, frame, sizeBytes: frame.sizeBytes, error: null, createdAt: ago(0), submittedAt: null }; }),
    { id: uuid("ffff0000", 2), productId: productId(3), origin: "fotos", license: "propia", status: "fallido", photos: ["/products/sol-brooklyn-dorado-con-cafe-frente.webp"], options: DEFAULT_OPTIONS, estimatedCredits: 35, consumedCredits: 0, progress: 0, draftUrl: null, sizeBytes: null, error: "Meshy no pudo leer las fotos. No cobró créditos.", createdAt: ago(3), submittedAt: ago(3) },
  ];
}

/** Recetas INVENTADAS para los pedidos con aumento. El primero sin pagar queda por revisar, para probar el paso completo. */
export function recetas(list: Order[]): Map<string, OrderRx> {
  const out = new Map<string, OrderRx>(), eye = (sph: number, cyl: number | null) => ({ sph, cyl, axis: cyl === null ? null : 90, add: null });
  const first = list.find((o) => o.needsRx && o.lens && (o.status === "pending_payment" || o.status === "rejected"));
  if (first) first.status = "pending_payment";
  for (const o of list) {
    if (!o.needsRx || !o.lens) continue;
    const wait = o === first;
    o.rxState = wait ? "por_revisar" : "lista";
    out.set(o.id, { state: o.rxState, message: null, totalBeforeClp: null, openUntil: null, log: [{ action: "recibida", at: o.createdAt, who: null }],
      items: [{ id: o.id, name: o.productName, color: o.colorName, lens: o.lens, use: "lejos", quantity: o.quantity, unitClp: o.unitClp, source: "escrita", reason: wait ? "fuera" : null, prism: false, pd: 62, hasFile: false, prescriptionId: null, od: eye(wait ? -5.25 : -1.25, -0.5), oi: eye(wait ? -4.75 : -1, null) }] });
  }
  return out;
}
