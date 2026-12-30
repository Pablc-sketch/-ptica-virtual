// Ubica los puntos de los rostros de ejemplo y los guarda junto a cada foto. Con --revisar solo comprueba que sigan calzando.
// Corre el mismo detector del probador, sin navegador y sin tarjeta gráfica.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { softCanvas } from "../src/lib/tryon/soft-gl.ts";
const root = fileURLToPath(new URL("..", import.meta.url)), V = `${root}public/vision/`, sharp = createRequire(import.meta.url)("sharp"), check = process.argv.includes("--revisar");
class Img { constructor(data, width, height) { Object.assign(this, { data, width, height }); } }
for (const n of ["VideoFrame", "ImageBitmap", "HTMLImageElement", "HTMLVideoElement", "HTMLCanvasElement", "OffscreenCanvas"]) globalThis[n] ??= class {};
Object.assign(globalThis, { self: globalThis, ImageData: Img, require: createRequire(import.meta.url), __filename: `${V}x.js`, __dirname: V });
(0, eval)(`${readFileSync(`${V}vision_wasm_internal.js`, "utf8")}\n;globalThis.ModuleFactory = ModuleFactory`);
const { FaceLandmarker } = await import("@mediapipe/tasks-vision");
const task = await FaceLandmarker.createFromOptions({ wasmBinaryPath: `${V}vision_wasm_internal.wasm` }, { canvas: softCanvas(), baseOptions: { modelAssetBuffer: new Uint8Array(readFileSync(`${V}face_landmarker.task`)), delegate: "CPU" }, runningMode: "IMAGE", numFaces: 1, outputFacialTransformationMatrixes: true });
let bad = 0;
for (const n of [1, 2, 3]) {
  const { data, info } = await sharp(`${root}public/tryon/modelo-${n}.webp`).resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const r = task.detect(new Img(new Uint8ClampedArray(data), info.width, info.height)), k = (v) => Math.round(v * 1e4) / 1e4, file = `${root}public/tryon/modelo-${n}.json`;
  const pts = r.faceLandmarks[0]?.map((p) => ({ x: k(p.x), y: k(p.y), z: k(p.z) })), m = r.facialTransformationMatrixes[0] && Array.from(r.facialTransformationMatrixes[0].data, k);
  if (!pts || !m) { bad++; console.log(`FALLA ejemplo ${n}: no encontró la cara`); continue; }
  if (!check) writeFileSync(file, JSON.stringify({ id: 0, pts, m }));
  const saved = JSON.parse(readFileSync(file, "utf8")).pts, off = Math.max(...pts.map((p, i) => Math.hypot(p.x - saved[i].x, p.y - saved[i].y)));
  if (off > 0.01) bad++;
  console.log(`${off > 0.01 ? "FALLA" : "OK   "} ejemplo ${n}: ${pts.length} puntos, diferencia ${off.toFixed(4)}`);
}
process.exit(bad ? 1 : 0);
