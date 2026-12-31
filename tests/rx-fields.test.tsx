import { createElement, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PowerField } from "../src/components/power-field";
import { RxFields, useRx, type Rx, type RxPair, type SavedRx } from "../src/components/rx-fields";
import { DEFAULT_RX_LIMITS } from "../src/lib/checkout/rx";

const pair = (key: string, use: "lejos" | "cerca"): RxPair => ({ key, title: `Marco ${key}`, detail: "Negro", treatment: "antirreflejo", use });
/** Dibuja el formulario después de aplicar lo que tocaría la persona. */
function show(pairs: RxPair[], touch?: (rx: Rx) => void, saved: SavedRx[] = []) {
  let last!: Rx;
  const html = renderToStaticMarkup(createElement(() => { const rx = useRx(pairs, DEFAULT_RX_LIMITS, saved), [done, setDone] = useState(false); if (touch && !done) { setDone(true); touch(rx); } last = rx; return createElement(RxFields, { rx, problem: null }); }));
  const form = new FormData(); last.append(form);
  return { html, rx: last, sent: JSON.parse(String(form.get("receta"))) as { key: string; from: string; value?: { od_sph: number } }[] };
}
const p = (n: number) => ({ sign: n < 0 ? "-" : "+", magnitude: Math.abs(n).toFixed(2) }) as const, none = { sign: "", magnitude: "" } as const;
const written = (n: number) => ({ od: { sph: p(n), cyl: none, axis: "" }, oi: { sph: p(n), cyl: none, axis: "" } });
const two = [pair("a", "lejos"), pair("b", "lejos")];

it("sin pares con aumento no pide receta", () => expect(show([]).html).toBe(""));
it("pide los dos ojos y el permiso", () => {
  const { html } = show([pair("a", "lejos")]);
  for (const t of ["Ojo derecho", "Ojo izquierdo", 'name="receta-acepto"', "Te ayudamos a medirla"]) expect(html).toContain(t);
  for (const t of ["Adición", "La de mi cuenta", "La misma receta"]) expect(html).not.toContain(t);
});
it("el segundo par no hereda nada: hay que elegir", () => {
  const { html, rx, sent } = show(two, (r) => r.set("a", written(-1)));
  expect(html).toContain("La misma receta"); expect(html).toContain("Otra receta"); expect(html.match(/aria-pressed="true"[^>]*>(La misma|Otra) receta/g)).toBeNull();
  expect(html.match(/Ojo derecho/g)).toHaveLength(1); expect(rx.status.map((s) => !!s.value)).toEqual([true, false]);
  expect(sent[1]).toEqual({ key: "b", from: "b", value: null });
});
it("la misma se manda una vez; otra se escribe aparte", () => {
  const same = show(two, (r) => { r.set("a", written(-1)); r.set("b", { same: true }); });
  expect(same.sent).toMatchObject([{ key: "a", from: "a", value: { od_sph: -1 } }, { key: "b", from: "a" }]); expect(same.rx.review).toBe(false); expect(same.html).toContain("Usamos la de Marco a"); expect(show(two).html).not.toContain("Usamos la de");
  const other = show(two, (r) => { r.set("a", written(-1)); r.set("b", { same: false, ...written(-3) }); });
  expect(other.html.match(/Ojo derecho/g)).toHaveLength(2); expect(other.sent.map((x) => x.value?.od_sph)).toEqual([-1, -3]);
});
it("para cerca pide la adición aunque el par de cerca sea el segundo", () => {
  const { html } = show([pair("a", "lejos"), pair("b", "cerca")], (r) => r.set("b", { same: true })); expect(html).toContain("Adición, ADD");
});
it("con foto o receta de la cuenta avisa que se revisa antes de elegir el archivo", () => {
  expect(show([pair("a", "lejos")]).rx.review).toBe(false); expect(show([pair("a", "lejos")], (r) => r.set("a", { mode: "foto" })).rx.review).toBe(true);
  expect(show([pair("a", "lejos")], (r) => r.set("a", { mode: "cuenta" }), [{ id: "x", label: "Enviada" }]).rx.review).toBe(true);
  expect(show([pair("a", "lejos")], (r) => r.set("a", written(-6))).rx.review).toBe(true);
});
it("ningún signo viene elegido", () => {
  const html = renderToStaticMarkup(createElement(PowerField, { id: "x-sphere", label: "Esfera", value: { ...none }, onChange: () => {} }));
  expect(html).toContain("Primero elige el signo"); expect(html).not.toContain('aria-pressed="true"'); expect(html).toMatch(/<button[^>]*disabled=""[^>]*>1\.25</); expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>\+0\.00</);
});
it("el cero no lleva signo", () => {
  const { html } = show([pair("a", "lejos")], (r) => r.set("a", written(0)));
  expect(html).not.toContain("+0.00"); expect(html).toContain("<span>0.00</span>");
});
