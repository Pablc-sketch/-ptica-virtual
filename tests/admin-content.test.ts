import { describe, expect, it } from "vitest";
import { auditValue } from "@/lib/admin/audit";
import { checkContent, contentDiff, moveItem, parseContent, slugify, type Pickable, type SiteContent } from "@/lib/admin/content";
import { contentState, DEMO_CONTENT, demoAudit, demoEvents, readSaved, writeSaved } from "@/lib/admin/demo-content";
import { products } from "@/lib/admin/demo-seed";
import { funnel } from "@/lib/admin/funnel";
import { allowedMoves, ORDER_STATUSES, staffMoves } from "@/lib/admin/order-status";
import { refundable, type Refund } from "@/lib/admin/refunds";
import { canOpen } from "@/lib/admin/roles";
import { autoSeo, catalogOrder } from "@/lib/admin/seo";

const frames: Pickable[] = products().map((p) => ({ slug: p.slug, name: p.name, image: p.image, priceClp: p.pairPriceClp, colors: p.variants.map((v) => ({ name: v.name, image: v.image })) }));
const edit = (f: (c: SiteContent) => void) => { const c = structuredClone(DEMO_CONTENT); f(c); return c; };

describe("portada editable", () => {
  it("la portada de ejemplo se puede publicar tal como está", () => { expect(checkContent(DEMO_CONTENT, frames)).toEqual([]); expect(parseContent(structuredClone(DEMO_CONTENT))).toEqual(DEMO_CONTENT); });
  it("explica cada problema sin tecnicismos", () => {
    const bad = checkContent(edit((c) => { c.hero.title = ""; c.hero.cta.href = "https://otro.sitio"; c.hero.slides[0].productSlug = "no-existe"; c.hero.slides[1].color = "Fucsia inventado"; c.collections[0].productSlugs = []; c.showcase.tiles[0].media!.src = "javascript:alert(1)"; }), frames);
    expect(bad).toHaveLength(6);
    for (const w of ["Falta el título de la portada.", "El botón principal debe llevar a una página de la tienda, por ejemplo /marcos.", "Portada 1: elige un marco publicado.", "Portada 2: Sicilia no tiene el color Fucsia inventado.", "Colección 1: agrega al menos un marco.", "vitrina 1: falta la foto."]) expect(bad).toContain(w);
  });
  it("no deja la tienda vacía ni acepta enlaces que salgan de ella", () => {
    expect(checkContent(edit((c) => c.hero.slides.forEach((s) => { s.visible = false; })), frames)).toContain("Deja al menos un marco visible en la portada.");
    for (const href of ["//malo.cl", "/\\malo.cl", "javascript:x", "marcos", ""]) expect(checkContent(edit((c) => { c.hero.cta.href = href; }), frames), href).toHaveLength(1);
  });
  it("lo que no tiene la forma esperada se rechaza entero", () => { for (const v of [null, [], "x", {}, { ...DEMO_CONTENT, hero: null }, { ...DEMO_CONTENT, sections: [{ id: 1 }] }]) expect(parseContent(v)).toBeNull(); });
  it("resume los cambios antes de publicar", () => {
    expect(contentDiff(DEMO_CONTENT, structuredClone(DEMO_CONTENT))).toEqual([]);
    expect(contentDiff(DEMO_CONTENT, edit((c) => { c.hero.title = "Otro"; c.announcement = { text: "Hola", href: null }; }))).toEqual(["Aparece un aviso superior", "Título de la portada"]);
  });
  it("mover y nombrar", () => { expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]); expect(moveItem([1, 2], 0, -1)).toEqual([1, 2]); expect(slugify("Ojo de Gato ¡Ñandú!")).toBe("ojo-de-gato-nandu"); });
  it("la prueba guarda borrador, publicación y versiones dentro de una cookie", () => {
    const s = readSaved(undefined); s.p = edit((c) => { c.hero.title = "Dos"; }); s.d = edit((c) => { c.hero.title = "Tres"; }); s.h = [DEMO_CONTENT]; s.n = 2; s.t = Date.now();
    const raw = writeSaved(s)!; expect(raw.length).toBeLessThanOrEqual(3600);
    const v = contentState(readSaved(raw), new Date());
    expect([v.published!.body.hero.title, v.draft!.body.hero.title, v.published!.id]).toEqual(["Dos", "Tres", 2]);
    expect(readSaved("basura").p).toBeNull();
  });
});

describe("permisos", () => {
  it("ventas abre pedidos, stock y clientes; nada más", () => {
    for (const p of ["/admin", "/admin/pedidos", "/admin/pedidos/abc", "/admin/stock", "/admin/clientes"]) expect(canOpen("ventas", p), p).toBe(true);
    for (const p of ["/admin/recetas", "/admin/cotizaciones", "/admin/precios", "/admin/analisis", "/admin/portada", "/admin/equipo", "/admin/cambios", "/admin/orden", "/admin/modelos", "/admin/productos", "/admin/stocks"]) expect(canOpen("ventas", p), p).toBe(false);
    expect(canOpen("customer", "/admin")).toBe(false); expect(canOpen("admin", "/admin/equipo")).toBe(true);
  });
  it("ventas despacha, pero no cobra, cancela ni corrige", () => {
    const all = ORDER_STATUSES.flatMap((f) => staffMoves(f).map((t) => `${f}>${t}`));
    expect(all).toEqual(["paid>ordered", "paid>shipped", "ordered>shipped", "shipped>delivered"]);
    for (const f of ORDER_STATUSES) for (const t of staffMoves(f)) expect(allowedMoves(f)).toContain(t);
  });
});

describe("devoluciones", () => {
  const r = (amountClp: number, status: Refund["status"], paymentId = "1"): Refund => ({ id: "x", paymentId, amountClp, reason: "r", status, at: "" }), pay = (refundedClp = 0) => ({ id: "1", amountClp: 38_000, refundedClp });
  it("descuenta lo devuelto y lo que sigue sin confirmar", () => {
    expect(refundable(pay(), [])).toBe(38_000); expect(refundable(pay(), [r(8000, "aprobada"), r(5000, "incierta")])).toBe(25_000);
    expect(refundable(pay(8000), [r(8000, "aprobada")])).toBe(30_000); // no lo cuenta dos veces
    expect(refundable(pay(), [r(38_000, "rechazada"), r(9000, "aprobada", "2")])).toBe(38_000); expect(refundable(pay(38_000), [r(5000, "aprobada")])).toBe(0);
  });
});

describe("de la visita a la compra", () => {
  const range = { from: "2026-12-01", to: "2026-12-02" }, e = (day: string, kind: "visita" | "ficha" | "carrito" | "pago" | "probador", people: number, productId: string | null = null) => ({ day, kind, people, productId });
  it("suma solo totales del período y toma las compras de los pedidos", () => {
    const f = funnel([e("2026-12-01", "visita", 60), e("2026-12-02", "visita", 40), e("2026-12-03", "visita", 999), e("2026-12-01", "ficha", 50), e("2026-12-01", "ficha", 30, "p1"), e("2026-12-01", "carrito", 10), e("2026-12-01", "pago", 5), e("2026-12-01", "probador", 20)], range, 2);
    expect(f.steps.map((s) => s.people)).toEqual([100, 50, 10, 5, 2]); expect(f.steps.map((s) => s.ofPrevious)).toEqual([null, 0.5, 0.2, 0.5, 0.4]); expect(f.tryOn).toBe(20); expect(f.empty).toBe(false);
  });
  it("sin visitas dice que no hay, no inventa porcentajes", () => { const f = funnel([], range, 3); expect(f.empty).toBe(true); expect(f.steps.every((s) => s.ofPrevious === null)).toBe(true); });
  it("las visitas de ejemplo siempre bajan paso a paso", () => { const f = funnel(demoEvents(new Date("2026-12-30T15:00:00Z")), { from: "2026-12-01", to: "2026-12-30" }, 1); for (let i = 1; i < 5; i++) expect(f.steps[i].people).toBeLessThanOrEqual(f.steps[i - 1].people); });
});

describe("orden, Google y registro", () => {
  it("ordena por lugar y deja al final los que no tienen", () => { const p = ["Zeta", "Alfa", "Beta"].map((name) => ({ id: name, name })); expect(catalogOrder(p, [{ productId: "Zeta", sortOrder: 1 }, { productId: "Beta", sortOrder: null }]).map((x) => x.id)).toEqual(["Zeta", "Alfa", "Beta"]); });
  it("el texto automático cabe en Google y solo dice lo que está en la ficha", () => {
    for (const p of products()) { const t = autoSeo(p); expect(t.title.length).toBeLessThanOrEqual(60); expect(t.description.length).toBeLessThanOrEqual(160); expect(t.description).toContain("$28.000"); }
    expect(autoSeo({ name: "Oslo", use: "optical", variants: [], pairPriceClp: null }).description).toBe("Oslo. Cómpralos online con despacho a todo Chile.");
  });
  it("el registro se lee en pesos y palabras", () => { expect(auditValue("pair_base_price_clp", "28000")).toBe("$28.000"); expect(auditValue("payment_fee_bp", "380")).toBe("3,8 %"); expect(auditValue("status", "published")).toBe("publicado"); expect(auditValue("title", null)).toBe("vacío"); expect(demoAudit(readSaved(undefined), new Date()).length).toBeGreaterThan(1); });
});
