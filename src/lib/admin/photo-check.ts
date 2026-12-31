// Revisión de cada foto antes de gastar créditos: tamaño, nitidez, luz y fondo. Trabaja sobre píxeles RGBA ya reducidos.
export type Pixels = { width: number; height: number; data: Uint8ClampedArray };
export type PhotoReport = { ok: boolean; problems: string[]; sharpness: number; background: number; brightness: number };
export const ANALYSIS_SIDE = 640;

export function checkPhoto(original: { width: number; height: number }, p: Pixels): PhotoReport {
  const { width: w, height: h, data } = p, n = w * h, g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  // Nitidez: percentil alto del laplaciano. El promedio castigaría un fondo blanco grande, que es justo lo que se pide.
  const lap: number[] = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; lap.push(Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w])); }
  lap.sort((a, b) => a - b);
  const sharpness = lap.length ? lap[Math.floor(lap.length * 0.995)] : 0;
  // Fondo: desviación de los bordes de la imagen.
  const edge: number[] = [], m = Math.max(2, Math.round(Math.min(w, h) * 0.04));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < m || y < m || x >= w - m || y >= h - m) edge.push(g[y * w + x]);
  const mean = edge.reduce((a, b) => a + b, 0) / Math.max(1, edge.length);
  const background = Math.sqrt(edge.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, edge.length));
  const problems: string[] = [];
  if (Math.min(original.width, original.height) < 700 || Math.max(original.width, original.height) < 1000) problems.push("Es muy chica. Usa la foto original, no una captura.");
  if (sharpness < 22) problems.push("Está borrosa. Apoya el celular y toca el marco para enfocar.");
  if (background > 26) problems.push("El fondo distrae. Ponla sobre una hoja blanca.");
  if (mean < 90) problems.push("Está oscura. Acércate a una ventana, sin sol directo.");
  return { ok: problems.length === 0, problems, sharpness: Math.round(sharpness), background: Math.round(background), brightness: Math.round(mean) };
}
