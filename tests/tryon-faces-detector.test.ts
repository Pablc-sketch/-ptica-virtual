// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { expect, it } from "vitest";
it("el detector ubica los rostros de ejemplo sin tarjeta gráfica y coincide con los puntos guardados", () => {
  // En una copia recién bajada los archivos del detector todavía no están.
  if (!existsSync("public/vision/face_landmarker.task")) execFileSync(process.execPath, ["scripts/prepare-vision-assets.mjs"], { stdio: "ignore", timeout: 60000 });
  const out = execFileSync(process.execPath, ["scripts/rostros-ejemplo.mjs", "--revisar"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 60000 });
  expect(out.match(/^OK +ejemplo/gm)).toHaveLength(3);
}, 120000);
