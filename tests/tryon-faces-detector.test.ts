// @vitest-environment node
import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
it("el detector ubica los rostros de ejemplo sin tarjeta gráfica y coincide con los puntos guardados", () => {
  const out = execFileSync(process.execPath, ["scripts/rostros-ejemplo.mjs", "--revisar"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 60000 });
  expect(out.match(/^OK +ejemplo/gm)).toHaveLength(3);
}, 60000);
