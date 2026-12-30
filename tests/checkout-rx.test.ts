import { describe, expect, it } from "vitest";
import { demoRxState } from "../src/lib/checkout/demo";
import { DEFAULT_RX_LIMITS, parsePowers, RX_FILE_MAX, rxLines, rxReason } from "../src/lib/checkout/rx";
import { cartKey, onePerRx } from "../src/lib/checkout/pricing";
import { readRx } from "../src/lib/checkout/rx-form";
import type { CartItem, RxValue } from "../src/lib/checkout/types";

// Recetas inventadas.
const base = { od_sph: -1.25, od_cyl: -0.5, od_axis: 90, od_add: null, oi_sph: -1, oi_cyl: null, oi_axis: null, oi_add: null, pd: null, prism: false };
const rx = (over: object = {}) => ({ source: "escrita", ...base, ...over }) as RxValue;
const why = (over: object, use: "lejos" | "cerca" = "lejos") => rxReason("antirreflejo", use, rx(over), DEFAULT_RX_LIMITS);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...Array(200).fill(1)]);
const lines = [{ key: "a", position: 1 }, { key: "b", position: 3 }];
const form = (entries: unknown, files: Record<string, File> = {}, ok = true) => { const f = new FormData(); f.set("receta", typeof entries === "string" ? entries : JSON.stringify(entries)); if (ok) f.set("receta-acepto", "on"); for (const [k, v] of Object.entries(files)) f.set(`receta-archivo:${k}`, v); return f; };

describe("qué graduación cubre el precio", () => {
  it("usa los topes de Lentia: esfera 4 y cilindro 2, en el ojo más exigente", () => {
    expect(why({})).toBeNull(); expect(why({ od_sph: -4, od_cyl: -2, oi_sph: 4 })).toBeNull();
    for (const o of [{ od_sph: -4.25 }, { oi_sph: 4.25 }, { od_cyl: -2.25 }]) expect(why(o)).toBe("fuera");
  });
  it("trata igual las dos formas de escribir el mismo cristal", () => { expect(why({ od_sph: 4, od_cyl: 2 })).toBe("fuera"); expect(why({ od_sph: -4, od_cyl: 2 })).toBeNull(); });
  it("de cerca suma la adición, y sin ella se revisa", () => {
    expect(why({ od_sph: 1.5, oi_sph: 1.5, od_cyl: null, od_add: 2.5, oi_add: 2.5 }, "cerca")).toBeNull(); expect(why({ od_sph: 2, oi_sph: 2, od_cyl: null, od_add: 2.5, oi_add: 2.5 }, "cerca")).toBe("fuera"); expect(why({}, "cerca")).toBe("sin_adicion");
  });
  it("sin tope confirmado, con prisma, foto o receta de la cuenta, siempre se revisa", () => {
    expect(rxReason("basico", "lejos", rx(), DEFAULT_RX_LIMITS)).toBe("sin_limite"); expect(why({ prism: true })).toBe("prisma"); expect(rxReason("antirreflejo", "lejos", { source: "foto" }, DEFAULT_RX_LIMITS)).toBe("foto");
  });
});

describe("lo que llega del formulario", () => {
  it("no adivina datos que faltan ni acepta valores imposibles", () => {
    expect(parsePowers(base)).toMatchObject({ od_sph: -1.25, oi_cyl: null });
    for (const o of [{ oi_sph: null }, { od_axis: null }, { od_axis: 181 }, { od_sph: -1.3 }, { od_sph: "-1.25" }, { od_sph: 99 }, { od_add: 9 }, { pd: 10 }]) expect(parsePowers({ ...base, ...o })).toBeNull();
    expect(parsePowers(null)).toBeNull();
  });
  it("solo los pares con aumento piden receta", () => {
    const i = (lens: CartItem["lens"]): CartItem => ({ productId: crypto.randomUUID(), variantId: null, quantity: 1, lens });
    expect(rxLines([i({ kind: "sol" }), i({ kind: "receta", use: "lejos", treatment: "basico" }), i({ kind: "sin_aumento", treatment: "filtro-azul" })]).map((x) => x.position)).toEqual([2]);
  });
  it("dos lentes iguales con aumento son dos pares y ninguno pasa sin su receta", async () => {
    const id = crypto.randomUUID(), i = (lens: CartItem["lens"], quantity: number): CartItem => ({ productId: id, variantId: null, quantity, lens }), near = i({ kind: "receta", use: "cerca", treatment: "antirreflejo" }, 3);
    const split = onePerRx([i({ kind: "sol" }, 2), near]), K = cartKey(near);
    expect(split.map((l) => l.quantity)).toEqual([2, 1, 1, 1]); expect(rxLines(split)).toEqual([{ key: K, position: 2 }, { key: `${K}#2`, position: 3 }, { key: `${K}#3`, position: 4 }]);
    const send = (...e: unknown[]) => readRx(form(e), rxLines(split));
    expect(await send({ key: K, from: K, value: rx() })).toEqual({ ok: false, key: `${K}#2`, why: "falta" });
    const r = await send({ key: K, from: K, value: rx() }, { key: `${K}#2`, from: K }, { key: `${K}#3`, from: `${K}#3`, value: rx({ od_sph: -3 }) });
    expect(r.ok && r.rx.map((v) => [v.position, v.source === "escrita" && v.od_sph])).toEqual([[2, -1.25], [3, -1.25], [4, -3]]);
  });
  it("exige permiso y una receta por par, y dice cuál falta", async () => {
    expect(await readRx(new FormData(), [])).toEqual({ ok: true, rx: [] });
    expect(await readRx(form([{ key: "a", from: "a", value: rx() }], {}, false), lines)).toEqual({ ok: false, key: "a", why: "permiso" });
    expect(await readRx(form([{ key: "a", from: "a", value: rx() }]), lines)).toEqual({ ok: false, key: "b", why: "falta" });
    for (const bad of ["{", "null", "[null]", [{ key: "a", from: "zz" }], [{ key: "a", from: "a", value: { source: "cuenta", prescription_id: "x" } }]]) expect((await readRx(form(bad), lines)).ok).toBe(false);
  });
  it("la misma receta sirve para dos pares y la foto se manda una vez", async () => {
    const r = await readRx(form([{ key: "a", from: "a", value: { source: "foto" } }, { key: "b", from: "a" }], { a: new File([JPG], "x.jpg") }), lines);
    expect(r.ok && r.rx.map((x) => [x.position, x.source, x.file?.length])).toEqual([[1, "foto", 272], [3, "foto", 272]]);
  });
  it("mira el contenido del archivo, no su nombre, y limita el peso", async () => {
    const one = [{ key: "a", from: "a", value: { source: "foto" } }];
    expect(await readRx(form(one, { a: new File(["<script>alert(1)</script>"], "receta.jpg", { type: "image/jpeg" }) }), lines.slice(0, 1))).toEqual({ ok: false, key: "a", why: "archivo" });
    expect(await readRx(form(one, { a: new File([JPG, new Uint8Array(RX_FILE_MAX)], "x.jpg") }), lines.slice(0, 1))).toEqual({ ok: false, key: "a", why: "archivo" });
    expect(await readRx(form(one), lines.slice(0, 1))).toEqual({ ok: false, key: "a", why: "falta" });
  });
});

it("compra de prueba: decide igual y no guarda la graduación", () => {
  const items = [{ kind: "sol", lens: null, use: null }, { kind: "receta", lens: "antirreflejo", use: "lejos" }] as const, at = (over: object = {}) => [{ ...rx(over), position: 2, consent_version: "x" }];
  expect(demoRxState([...items], at())).toBe("lista"); expect(demoRxState([...items], at({ od_sph: -7 }))).toBe("por_revisar"); expect(demoRxState([...items], [])).toBeNull(); expect(demoRxState([items[0]], [])).toBe("no_aplica");
});
