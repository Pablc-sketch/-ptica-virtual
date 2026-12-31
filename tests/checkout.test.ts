import { describe, expect, it } from "vitest";
import type { CatalogProduct } from "../src/lib/catalog-types";
import { fromCount } from "../src/lib/checkout/availability";
import { applyDemoPayment, decodeDemo, demoWaits } from "../src/lib/checkout/demo";
import { isDemo } from "../src/lib/checkout/mode";
import { describeOrder } from "../src/lib/checkout/order-view";
import { cartKey, DEFAULT_EXTRAS, parseCart, priceCart, stockKey, toDbItems, unitPrice } from "../src/lib/checkout/pricing";
import { checkoutError } from "../src/lib/checkout/store";
import type { CartItem, LensChoice, OrderView } from "../src/lib/checkout/types";

const A = "10000000-0000-4000-8000-000000000001", B = "10000000-0000-4000-8000-000000000002", RED = "20000000-0000-4000-8000-000000000001";
const product = (over: Partial<CatalogProduct>): CatalogProduct => ({ id: A, slug: "a", name: "A", sku: null, brand: null, description: null, priceClp: null, pairBasePriceClp: 28000, frameShape: null, material: null, color: null, gender: null, lensWidthMm: null, bridgeMm: null, templeMm: null, images: [{ url: "/a.webp", alt: "A" }], modelUrl: null, use: "optical", variants: [], ...over });
const rx = (treatment: "basico" | "antirreflejo" | "filtro-azul" = "antirreflejo", use: "lejos" | "cerca" = "lejos"): LensChoice => ({ kind: "receta", use, treatment });
const item = (over: Partial<CartItem> = {}): CartItem => ({ productId: A, variantId: null, lens: rx(), quantity: 1, ...over });

describe("carrito: lo que se guarda y lo que se lee", () => {
  it("descarta datos dañados, cantidades raras y cualquier precio que venga dentro", () => {
    expect(parseCart("x")).toEqual([]); expect(parseCart([null, 1, {}, { ...item(), productId: "no" }, { ...item(), quantity: 0 }, { ...item(), quantity: 1.5 }, { ...item(), lens: { kind: "receta", use: "lejos", treatment: "gratis" } }])).toEqual([]);
    expect(parseCart([{ ...item(), price: 1, unitClp: 1 }])).toEqual([item()]);
  });
  it("junta líneas iguales, separa cristales distintos y respeta los topes", () => {
    expect(parseCart([item(), item({ quantity: 2 }), item({ lens: rx("filtro-azul") })]).map((x) => x.quantity)).toEqual([3, 1]);
    expect(parseCart([item({ quantity: 5 }), item({ quantity: 5 })])[0].quantity).toBe(5);
    expect(cartKey(item({ lens: rx("basico", "cerca") }))).not.toBe(cartKey(item({ lens: rx("basico", "lejos") })));
  });
  it("manda a la base elecciones, nunca montos", () => {
    expect(toDbItems([item(), item({ productId: B, lens: { kind: "sol" } })])).toEqual([{ product_id: A, variant_id: null, kind: "receta", lens_option: "antirreflejo", rx_use: "lejos", quantity: 1 }, { product_id: B, variant_id: null, kind: "sol", lens_option: null, rx_use: null, quantity: 1 }]);
  });
});

describe("precio mostrado", () => {
  it("suma el tratamiento elegido una sola vez", () => {
    expect((["basico", "antirreflejo", "filtro-azul"] as const).map((t) => unitPrice(product({}), rx(t), DEFAULT_EXTRAS))).toEqual([28000, 38000, 48000]);
    expect(unitPrice(product({}), { kind: "sin_aumento", treatment: "filtro-azul" }, DEFAULT_EXTRAS)).toBe(38000);
  });
  it("sol no lleva cristal, óptico no se vende como sol y sin precio no se vende", () => {
    expect(unitPrice(product({ use: "solar" }), { kind: "sol" }, DEFAULT_EXTRAS)).toBe(28000); expect(unitPrice(product({ use: "solar" }), rx(), DEFAULT_EXTRAS)).toBeNull();
    expect(unitPrice(product({}), { kind: "sol" }, DEFAULT_EXTRAS)).toBeNull(); expect(unitPrice(product({ pairBasePriceClp: null }), rx(), DEFAULT_EXTRAS)).toBeNull(); expect(unitPrice(product({ pairBasePriceClp: 100.5 }), rx(), DEFAULT_EXTRAS)).toBeNull();
  });
  it("suma líneas y bloquea lo agotado, lo retirado y el color que ya no existe", () => {
    const products = [product({}), product({ id: B, use: "solar", variants: [{ id: RED, name: "Rojo", hex: "#f00", hex2: null, front: null }] })], sun = item({ productId: B, variantId: RED, lens: { kind: "sol" }, quantity: 2 });
    expect(priceCart([item(), sun], products, DEFAULT_EXTRAS, new Map())).toMatchObject({ subtotalClp: 94000, units: 3, ready: true });
    expect(priceCart([sun], products, DEFAULT_EXTRAS, new Map([[stockKey(B, RED), fromCount(1)]]))).toMatchObject({ ready: false, lines: [{ problem: "Quedan 1." }] });
    for (const bad of [item({ productId: crypto.randomUUID() }), { ...sun, variantId: crypto.randomUUID() }]) expect(priceCart([bad], products, DEFAULT_EXTRAS, new Map()).ready).toBe(false);
    expect(priceCart([item()], products, DEFAULT_EXTRAS, new Map([[stockKey(A, null), fromCount(0)]])).ready).toBe(false);
  });
});

describe("errores y textos", () => {
  it("traduce lo que responde la base", () => {
    expect(checkoutError("total_changed:42000")).toEqual({ code: "total_changed", totalClp: 42000 }); expect(checkoutError("out_of_stock:2")).toEqual({ code: "out_of_stock", position: 2 }); expect(checkoutError("out_of_stock:0")).toEqual({ code: "out_of_stock", position: null });
    for (const [m, code] of [["rx_required:1", "rx"], ["invalid_rx", "rx"], ["rx_file", "rx_file"], ["rx_storage", "rx_storage"], ["rx_pending", "rx_pending"], ["stock_pending", "stock_pending"]]) expect(checkoutError(m).code).toBe(code);
    expect(checkoutError("checkout_closed").code).toBe("closed"); expect(checkoutError("otra cosa").code).toBe("unavailable");
  });
  const base = { status: "pending_payment", payment_state: "sin_pago", cancel_reason: null, total: 42000, refunded: 0, shipping_method: "despacho", needs_prescription: true, has_prescription: true, rx_state: "lista", rx_message: null, total_before_rx: null } as const;
  it("solo ofrece pagar cuando no hay un pago en curso ni hecho", () => {
    expect(describeOrder(base).canPay).toBe(true); expect(describeOrder({ ...base, status: "rejected", payment_state: "rechazado" }).canPay).toBe(true);
    expect(describeOrder({ ...base, payment_state: "pendiente" }).canPay).toBe(false);
    for (const status of ["paid", "ordered", "shipped", "delivered"] as const) expect(describeOrder({ ...base, status, payment_state: "aprobado" }).canPay).toBe(false);
  });
  it("no ofrece pagar mientras falte la receta y muestra el precio nuevo", () => {
    for (const rx_state of ["por_revisar", "otra"] as const) expect(describeOrder({ ...base, rx_state })).toMatchObject({ canPay: false, detail: expect.stringContaining("No se cobró nada") });
    expect(describeOrder({ ...base, rx_state: "otra", rx_message: "Salió borrosa." }).detail).toContain("Salió borrosa.");
    const c = describeOrder({ ...base, rx_state: "confirmada", total: 49000, total_before_rx: 42000 }); expect(c.canPay).toBe(true); expect(c.detail).toContain("$49.000"); expect(c.detail).toContain("$42.000");
    expect(describeOrder({ ...base, status: "cancelled", cancel_reason: "comprador" }).detail).toContain("borramos tu receta");
  });
  it("no ofrece pagar un marco sin confirmar, y después sí", () => {
    expect(describeOrder({ ...base, stock_state: "por_confirmar" })).toMatchObject({ title: "Estamos confirmando tu marco", canPay: false, detail: expect.stringContaining("No se cobró nada") });
    expect(describeOrder({ ...base, rx_state: "por_revisar", stock_state: "por_confirmar" }).detail).toContain("el marco esté");
    for (const x of [{ rx_state: "por_revisar" as const }, { stock_state: "por_confirmar" as const }]) expect(describeOrder({ ...base, ...x }).detail).toContain("por WhatsApp");
    expect(describeOrder({ ...base, rx_state: "confirmada", stock_state: "por_confirmar" }).canPay).toBe(false);
    expect(describeOrder({ ...base, stock_state: "confirmado" }).canPay).toBe(true);
    for (const o of [{ stock_state: "por_confirmar" }, { rx_state: "otra" }] as const) expect(demoWaits({ rx_state: "lista", ...o })).toBe(true); expect(demoWaits({ rx_state: "lista", stock_state: "confirmado" })).toBe(false);
  });
  it("no dice que devolvió dinero que no ha devuelto", () => {
    expect(describeOrder({ ...base, status: "cancelled", payment_state: "aprobado" }).detail).toContain("falta devolverte"); expect(describeOrder({ ...base, status: "cancelled", payment_state: "devuelto", refunded: 42000 }).title).toContain("dinero devuelto");
    expect(describeOrder({ ...base, status: "cancelled", cancel_reason: "expired" }).detail).toContain("no se cobró nada");
  });
});

describe("compra de prueba", () => {
  it("nunca se activa en producción", () => {
    expect(isDemo({ VERCEL_ENV: "production", CHECKOUT_DEMO: "1" })).toBe(false); expect(isDemo({})).toBe(false); expect(isDemo({ VERCEL_ENV: "preview" })).toBe(true); expect(isDemo({ CHECKOUT_DEMO: "1" })).toBe(true); expect(isDemo({ VERCEL_ENV: "preview", CHECKOUT_DEMO: "0" })).toBe(false);
  });
  it("un pago aprobado no vuelve atrás y una cookie dañada se ignora", () => {
    const o = { id: A, token: "t", key: "k", status: "pending_payment", payment_state: "sin_pago", paid_at: null, items: [] } as unknown as OrderView & { token: string; key: string };
    const paid = applyDemoPayment(o, "approved"); expect(paid).toMatchObject({ status: "paid", payment_state: "aprobado" }); expect(applyDemoPayment(paid, "rejected")).toBe(paid);
    expect(applyDemoPayment(o, "rejected").status).toBe("rejected"); expect(decodeDemo("%%%")).toBeNull(); expect(decodeDemo(undefined)).toBeNull();
  });
});
