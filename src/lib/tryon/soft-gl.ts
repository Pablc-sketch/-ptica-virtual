/**
 * MediaPipe pide un lienzo WebGL aunque calcule con el procesador: lo usa solo para recibir la imagen y volver a leerla.
 * Este lienzo de reemplazo hace esas dos cosas en memoria, así el probador ubica la cara en equipos sin gráficos 3D.
 */
type Picture = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };
type Texture = { pic?: Picture };
const PACK = 35051, NAMES: Record<number, unknown> = { 0x1f00: "procesador", 0x1f01: "procesador", 0x1f02: "WebGL 2.0", 0x8b8c: "WebGL GLSL ES 3.00", 0x0d33: 8192 };

export function pixels(src: ImageBitmap | Picture): Picture {
  if ("data" in src) return src;
  const c = new OffscreenCanvas(src.width, src.height).getContext("2d", { willReadFrequently: true })!;
  c.drawImage(src, 0, 0);
  return c.getImageData(0, 0, src.width, src.height);
}

export function softCanvas(read: (src: ImageBitmap | Picture) => Picture = pixels): OffscreenCanvas {
  let texture: Texture | null = null, frame: { texture?: Texture } | null = null, pack: { bytes?: Uint8Array | Uint8ClampedArray } | null = null;
  const known: Record<string, unknown> = {
    TEXTURE_2D: 3553, RGBA: 6408, UNSIGNED_BYTE: 5121, UNPACK_FLIP_Y_WEBGL: 37440, TEXTURE_MIN_FILTER: 10241, TEXTURE_MAG_FILTER: 10240, TEXTURE_WRAP_S: 10242, TEXTURE_WRAP_T: 10243, CLAMP_TO_EDGE: 33071, LINEAR: 9729, TEXTURE0: 33984,
    getSupportedExtensions: () => ["EXT_color_buffer_float", "OES_texture_float_linear"], getExtension: () => ({}), getContextAttributes: () => ({}), getParameter: (p: number) => NAMES[p] ?? 0, getError: () => 0, isContextLost: () => false,
    createTexture: () => ({}), bindTexture: (_: number, t: Texture | null) => { texture = t; }, createFramebuffer: () => ({}), bindFramebuffer: (_: number, f: typeof frame) => { frame = f; },
    framebufferTexture2D: (_: number, __: number, ___: number, t: Texture | null) => { if (frame) frame.texture = t ?? undefined; }, checkFramebufferStatus: () => 36053, fenceSync: () => ({}), clientWaitSync: () => 37146,
    createBuffer: () => ({}), bindBuffer: (target: number, b: typeof pack) => { if (target === PACK) pack = b; },
    texImage2D: (...a: unknown[]) => { const s = a.at(-1); if (texture && a.length === 6 && s && typeof s === "object") texture.pic = read(s as ImageBitmap); },
    readPixels: (x: number, y: number, w: number, h: number, _: number, __: number, to: Uint8Array | number, at = 0) => {
      const p = frame?.texture?.pic; if (!p || x || y || w !== p.width) throw new Error("lectura no prevista");
      const bytes = p.data.subarray(0, w * h * 4); if (typeof to === "number") { if (pack) pack.bytes = bytes; } else to.set(bytes, at);
    },
    getBufferSubData: (_: number, __: number, to: Uint8Array, at = 0) => { if (pack?.bytes) new Uint8Array(to.buffer, to.byteOffset + at * to.BYTES_PER_ELEMENT, pack.bytes.length).set(pack.bytes); },
  };
  // Lo que no hace falta para mover la imagen se acepta y no hace nada; las variables internas de la librería parten vacías.
  const gl = new Proxy(known, { get: (t, k) => (k in t ? t[k as string] : typeof k !== "string" || /^(current|last)/.test(k) ? undefined : /^[A-Z0-9_]+$/.test(k) ? 0 : () => undefined) });
  const canvas: Record<string, unknown> = { width: 1, height: 1, getContext: () => gl, addEventListener() {}, removeEventListener() {} };
  canvas.getContextSafariWebGL2Fixed = canvas.getContext; known.canvas = canvas; // la librería deja de comprobar la clase del contexto
  return canvas as unknown as OffscreenCanvas;
}
