import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
// Detecta el rostro en un hilo aparte, dentro del equipo. Nada de esto sale a la red.
type In = { id: number; bitmap: ImageBitmap; t: number; still: boolean; origin: string };
let task: Promise<FaceLandmarker> | undefined, delegate: "GPU" | "CPU" = "GPU", mode: "VIDEO" | "IMAGE" = "VIDEO", lastT = 0;
const make = async (origin: string) => {
  const files = await FilesetResolver.forVisionTasks(`${origin}/vision`);
  const open = () => FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `${origin}/vision/face_landmarker.task`, delegate }, runningMode: mode, numFaces: 1, outputFaceBlendshapes: false, outputFacialTransformationMatrixes: true });
  try { return await open(); } catch (e) { if (delegate === "CPU") throw e; delegate = "CPU"; return open(); }
};
self.onmessage = async ({ data: { id, bitmap, t, still, origin } }: MessageEvent<In>) => {
  const run = async () => {
    const d = await (task ??= make(origin));
    if (mode !== (still ? "IMAGE" : "VIDEO")) { mode = still ? "IMAGE" : "VIDEO"; await d.setOptions({ runningMode: mode }); }
    const t0 = performance.now();
    if (!still) lastT = Math.max(lastT + 1, Math.round(t));
    const r = still ? d.detect(bitmap) : d.detectForVideo(bitmap, lastT);
    const pts = r.faceLandmarks[0] ?? null, m = r.facialTransformationMatrixes?.[0]?.data ?? null;
    return { id, pts, m: m ? Array.from(m) : null, ms: performance.now() - t0, delegate };
  };
  try {
    let out;
    try { out = await run(); } catch (e) {
      // Algunas tarjetas gráficas aceptan el modelo y fallan al usarlo: se repite una vez con el procesador.
      if (delegate === "CPU") throw e;
      delegate = "CPU"; task = undefined; out = await run();
    }
    self.postMessage({ ...out, bitmap }, { transfer: [bitmap] });
  } catch { task = undefined; self.postMessage({ id, error: true, bitmap }, { transfer: [bitmap] }); }
};
