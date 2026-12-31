import type { Encode } from "@/lib/model3d/glb-tools";
/** Achica cada textura a `side` px. Usa JPG si es opaca y conserva PNG si tiene transparencia. */
export const textureEncoder = (side: number): Encode => async (bytes, mime) => {
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: mime }), { premultiplyAlpha: "none", colorSpaceConversion: "none" }); } catch { return null; }
  const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const x = c.getContext("2d", { willReadFrequently: true })!; x.imageSmoothingQuality = "high"; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  let opaque = mime === "image/jpeg";
  if (!opaque) { const d = x.getImageData(0, 0, c.width, c.height).data; opaque = true; for (let i = 3; i < d.length; i += 4) if (d[i] < 255) { opaque = false; break; } }
  const out = opaque ? "image/jpeg" : "image/png", blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, out, 0.9));
  return blob ? { bytes: new Uint8Array(await blob.arrayBuffer()), mime: out } : null;
};
