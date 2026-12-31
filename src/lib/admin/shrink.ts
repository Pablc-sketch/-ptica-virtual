/** Achica la foto en el equipo de quien la sube y la vuelve a codificar: pesa menos y pierde ubicación y datos del celular. */
export async function shrinkImage(file: File, maxSide: number, minWidth = 0): Promise<{ blob: Blob; width: number; height: number }> {
  if (file.size > 30 * 1024 * 1024) throw new Error("Esa foto supera 30 MB.");
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error("No se pudo leer esa foto. Si es HEIC de iPhone, guárdala como JPG."); }
  if (bmp.width < minWidth) { const w = bmp.width; bmp.close(); throw new Error(`Es muy chica: mide ${w} px de ancho y hacen falta ${minWidth}.`); }
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("No se pudo preparar la foto."))), "image/webp", 0.86));
  return { blob, width: c.width, height: c.height };
}
