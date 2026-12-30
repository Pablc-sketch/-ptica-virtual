import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
// Detecta el rostro en un hilo aparte, dentro del equipo. Nada de esto sale a la red.
type In = { id: number; bitmap: ImageBitmap; t: number; still: boolean; origin: string };
type Kind = { still: boolean; delegate: "GPU" | "CPU" };
const open = async (origin: string, k: Kind) => FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks(`${origin}/vision`), {
  baseOptions: { modelAssetPath: `${origin}/vision/face_landmarker.task`, delegate: k.delegate }, runningMode: k.still ? "IMAGE" : "VIDEO", numFaces: 1, outputFaceBlendshapes: false, outputFacialTransformationMatrixes: true,
});
let still: Promise<FaceLandmarker> | undefined, live: Promise<FaceLandmarker> | undefined, delegate: Kind["delegate"] = "GPU", lastT = 0, blanks = 0, trusted = false;
self.onmessage = async ({ data: d }: MessageEvent<In>) => {
  const { id, bitmap, origin } = d;
  const look = async () => {
    // La foto se analiza una sola vez: el procesador basta y es igual en todos los equipos. El video usa la tarjeta gráfica si sirve.
    const task = d.still ? await (still ??= open(origin, { still: true, delegate: "CPU" })) : await (live ??= open(origin, { still: false, delegate })), t0 = performance.now();
    if (!d.still) lastT = Math.max(lastT + 1, Math.round(d.t));
    const r = d.still ? task.detect(bitmap) : task.detectForVideo(bitmap, lastT), m = r.facialTransformationMatrixes?.[0]?.data;
    return { id, pts: r.faceLandmarks[0] ?? null, m: m ? Array.from(m) : null, ms: performance.now() - t0, delegate: d.still ? "CPU" : delegate };
  };
  const toCpu = async () => { const old = live; live = undefined; delegate = "CPU"; await old?.then((x) => x.close(), () => {}); };
  try {
    let out;
    try { out = await look(); } catch (e) {
      // Algunas tarjetas gráficas aceptan el modelo y fallan al usarlo: se sigue con el procesador.
      if (d.still || delegate === "CPU") throw e;
      await toCpu(); out = await look();
    }
    if (!d.still && delegate === "GPU" && !trusted) {
      if (out.pts) trusted = true;
      else if (++blanks >= 12) { await toCpu(); out = await look(); } // quizás no hay nadie, o esa tarjeta no ve nada: se comprueba de la otra forma
    }
    self.postMessage({ ...out, bitmap }, { transfer: [bitmap] });
  } catch (e) { if (d.still) still = undefined; else live = undefined; console.error("probador", e instanceof Error ? e.message : e); self.postMessage({ id, error: true, bitmap }, { transfer: [bitmap] }); }
};
