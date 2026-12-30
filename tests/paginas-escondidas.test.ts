import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Next deja escondidas las últimas páginas visitadas. Un selector que mira "lo que hay en la página" tiene que saltarse las escondidas.
it("el encabezado y el pie no reaccionan a una página escondida", () => {
  const css = readFileSync("src/app/estudio.css", "utf8"), rules = css.split("\n").filter((l) => /^\s*(\.hd|body|main|#contenido)/.test(l) && l.includes(':has('));
  expect(rules.length).toBeGreaterThanOrEqual(5);
  for (const l of rules) expect(l).toContain(':not([style*="display: none"])');
});
