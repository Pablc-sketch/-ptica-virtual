import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { RxFields, useRx, type RxPair, type SavedRx } from "../src/components/rx-fields";
import { DEFAULT_RX_LIMITS } from "../src/lib/checkout/rx";

const pair = (key: string, use: "lejos" | "cerca"): RxPair => ({ key, title: `Marco ${key}`, detail: "Negro", treatment: "antirreflejo", use });
const html = (pairs: RxPair[], saved: SavedRx[] = []) => renderToStaticMarkup(createElement(() => { const rx = useRx(pairs, DEFAULT_RX_LIMITS, saved); return createElement(RxFields, { rx, problem: null }); }));

it("sin pares con aumento no pide receta", () => expect(html([])).toBe(""));
it("pide los dos ojos y el permiso; el segundo par puede usar la misma", () => {
  const one = html([pair("a", "lejos")]); expect(one).toContain("Ojo derecho"); expect(one).toContain("Ojo izquierdo"); expect(one).toContain('name="receta-acepto"'); expect(one).not.toContain("Adición"); expect(one).not.toContain("La de mi cuenta");
  const two = html([pair("a", "lejos"), pair("b", "cerca")], [{ id: "x", label: "Enviada" }]); expect(two.match(/Ojo derecho/g)).toHaveLength(1); expect(two).toContain("Es la misma receta del primer par"); expect(two).toContain("Adición, ADD"); expect(two).toContain("La de mi cuenta");
});
