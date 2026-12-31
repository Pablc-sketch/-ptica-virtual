import { connection } from "next/server";
import { demoMode } from "@/lib/admin/demo-mode";
import { isTone, sampleFrameGlb } from "@/lib/admin/frame-glb";

// Marco genérico para probar el visor. Solo existe en la versión de prueba.
export async function GET(req: Request) {
  await connection(); // se decide en cada visita, no al compilar
  if (!demoMode()) return new Response(null, { status: 404 });
  const tone = new URL(req.url).searchParams.get("tono");
  return new Response(sampleFrameGlb(isTone(tone) ? tone : "dorado").slice().buffer as ArrayBuffer, { headers: { "Content-Type": "model/gltf-binary", "Cache-Control": "private, max-age=3600" } });
}
