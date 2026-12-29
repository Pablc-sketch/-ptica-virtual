// Portada: un mundo borroso que solo se ve nítido a través de los cristales. Al bajar, la vista atraviesa el marco.
// Canvas 2D a mano, sin librerías: dos versiones del mundo (borrosa y nítida) y un recorte con la forma real de los cristales.
const LENSES = [
  { x: 0.27, y: 0.5, path: "M0.4325 0.4987C0.4301 0.5357 0.4249 0.5711 0.4203 0.6045C0.4157 0.6380 0.4108 0.6693 0.4051 0.6995C0.3995 0.7297 0.3938 0.7598 0.3866 0.7856C0.3794 0.8114 0.3709 0.8347 0.3620 0.8545C0.3531 0.8742 0.3433 0.8911 0.3333 0.9040C0.3233 0.9170 0.3126 0.9262 0.3021 0.9323C0.2915 0.9384 0.2808 0.9396 0.2700 0.9409C0.2592 0.9421 0.2484 0.9429 0.2374 0.9398C0.2263 0.9368 0.2150 0.9318 0.2038 0.9226C0.1926 0.9134 0.1809 0.9018 0.1702 0.8846C0.1596 0.8674 0.1488 0.8453 0.1397 0.8193C0.1305 0.7933 0.1225 0.7616 0.1153 0.7285C0.1082 0.6954 0.1021 0.6589 0.0970 0.6206C0.0918 0.5823 0.0870 0.5413 0.0842 0.4987C0.0813 0.4561 0.0793 0.4100 0.0799 0.3649C0.0805 0.3197 0.0798 0.2641 0.0876 0.2277C0.0953 0.1912 0.1129 0.1652 0.1267 0.1461C0.1404 0.1270 0.1567 0.1204 0.1702 0.1128C0.1838 0.1052 0.1961 0.1024 0.2078 0.1003C0.2195 0.0982 0.2302 0.0998 0.2405 0.1002C0.2509 0.1006 0.2604 0.1003 0.2700 0.1028C0.2796 0.1053 0.2888 0.1107 0.2984 0.1153C0.3080 0.1199 0.3177 0.1228 0.3275 0.1305C0.3373 0.1381 0.3470 0.1486 0.3573 0.1611C0.3676 0.1736 0.3789 0.1861 0.3892 0.2054C0.3996 0.2247 0.4118 0.2472 0.4194 0.2768C0.4270 0.3063 0.4327 0.3456 0.4349 0.3826C0.4371 0.4196 0.4349 0.4617 0.4325 0.4987Z" },
  { x: 0.73, y: 0.5, path: "M0.9142 0.4987C0.9112 0.5412 0.9073 0.5819 0.9022 0.6200C0.8972 0.6581 0.8909 0.6942 0.8839 0.7274C0.8769 0.7606 0.8694 0.7934 0.8603 0.8193C0.8512 0.8451 0.8400 0.8658 0.8292 0.8826C0.8185 0.8994 0.8069 0.9107 0.7958 0.9202C0.7847 0.9298 0.7736 0.9364 0.7626 0.9398C0.7517 0.9433 0.7408 0.9421 0.7300 0.9409C0.7192 0.9396 0.7085 0.9384 0.6979 0.9323C0.6874 0.9262 0.6768 0.9167 0.6667 0.9040C0.6567 0.8914 0.6464 0.8762 0.6375 0.8565C0.6286 0.8367 0.6206 0.8116 0.6134 0.7856C0.6061 0.7596 0.5997 0.7308 0.5941 0.7006C0.5885 0.6704 0.5843 0.6382 0.5797 0.6045C0.5751 0.5709 0.5692 0.5358 0.5667 0.4987C0.5641 0.4616 0.5619 0.4190 0.5643 0.3820C0.5666 0.3450 0.5728 0.3062 0.5806 0.2768C0.5883 0.2473 0.6004 0.2247 0.6108 0.2054C0.6211 0.1861 0.6324 0.1732 0.6427 0.1611C0.6531 0.1490 0.6631 0.1404 0.6729 0.1328C0.6827 0.1251 0.6921 0.1202 0.7016 0.1153C0.7111 0.1103 0.7204 0.1053 0.7300 0.1028C0.7396 0.1003 0.7491 0.1006 0.7595 0.1002C0.7698 0.0998 0.7805 0.0982 0.7922 0.1003C0.8039 0.1024 0.8162 0.1052 0.8298 0.1128C0.8433 0.1204 0.8596 0.1270 0.8733 0.1461C0.8871 0.1652 0.9047 0.1912 0.9124 0.2277C0.9202 0.2641 0.9198 0.3197 0.9201 0.3649C0.9204 0.4100 0.9171 0.4562 0.9142 0.4987Z" },
];
const FRAME_RATIO = 389 / 1200;
const ORANGE = "#f4794a";
const WIDE = ["MIRA", "LO QUE TE", "ESTABAS PERDIENDO"];
const TALL = ["MIRA", "LO QUE", "TE ESTABAS", "PERDIENDO"];
// Letras sueltas del fondo: [letra, x, y, tamaño], con x e y como fracción de la pantalla.
const FAR: [string, number, number, number][] = [
  ["E", 0.08, 0.1, 0.13], ["Z", 0.9, 0.08, 0.1], ["O", 0.52, 0.05, 0.05], ["C", 0.05, 0.68, 0.09], ["D", 0.93, 0.7, 0.12],
  ["P", 0.34, 0.76, 0.06], ["F", 0.66, 0.67, 0.08], ["T", 0.93, 0.4, 0.06], ["A", 0.27, 0.07, 0.05], ["L", 0.05, 0.4, 0.07],
];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;

type Layer = { sharp: HTMLCanvasElement; soft: HTMLCanvasElement };

export function startLensJourney(track: HTMLElement, canvas: HTMLCanvasElement, frameSrc: string): () => void {
  const context = canvas.getContext("2d");
  if (!context || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const ctx: CanvasRenderingContext2D = context;
  const paths = LENSES.map((l) => new Path2D(l.path));
  const family = getComputedStyle(track).getPropertyValue("--font-chart").trim() || "sans-serif";
  const image = new Image();
  let w = 0, h = 0, dpr = 1, title: Layer | null = null, far: Layer | null = null, shadow: HTMLCanvasElement | null = null;
  let raf = 0, alive = true, ready = false, born = 0, held = false, hold = 0;
  let px = 0, py = 0, gx = 0, gy = 0; // desplazamiento actual y buscado por el dedo o el cursor

  const make = (cw: number, ch: number) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(cw)); c.height = Math.max(1, Math.round(ch)); return c; };
  // Desenfoque por reducción y ampliación sucesiva: se ve igual en todos los navegadores, también en los que no tienen ctx.filter.
  function soften(src: HTMLCanvasElement, radius: number) {
    let c = src, steps = 0;
    for (let r = radius; r > 1.6; r /= 2) {
      const n = make(c.width / 2, c.height / 2), g = n.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      g.drawImage(c, 0, 0, n.width, n.height);
      c = n;
      steps++;
    }
    for (; steps > 1; steps--) {
      const n = make(c.width * 2, c.height * 2), g = n.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      g.drawImage(c, 0, 0, n.width, n.height);
      c = n;
    }
    return c;
  }
  function layer(paint: (g: CanvasRenderingContext2D) => void, blur: number): Layer {
    const sharp = make(w * dpr, h * dpr), g = sharp.getContext("2d")!;
    g.scale(dpr, dpr);
    g.fillStyle = "#000";
    g.textBaseline = "alphabetic";
    paint(g);
    return { sharp, soft: soften(sharp, blur * dpr) };
  }
  // El texto queda sobre el centro para dejarle aire al precio y los botones de abajo.
  const middle = () => h * (h > w ? 0.37 : 0.42);
  function build() {
    const box = canvas.getBoundingClientRect();
    w = box.width;
    h = box.height;
    if (!w || !h) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    let block = { w: 0, h: 0 };
    title = layer((g) => {
      const rows = h > w ? TALL : WIDE, width = Math.min(w * 0.9, h * 1.12), gap = width * 0.055;
      const sizes = rows.map((r) => { g.font = `100px ${family}`; return (100 * width) / g.measureText(r).width; });
      block = { w: width, h: sizes.reduce((a, s) => a + s / 2, 0) + gap * (rows.length - 1) };
      let y = middle() - (sizes.reduce((a, s) => a + s / 2, 0) + gap * (rows.length - 1)) / 2;
      rows.forEach((r, i) => { y += sizes[i] / 2; g.font = `${sizes[i]}px ${family}`; g.fillText(r, (w - width) / 2, y); y += gap; });
    }, Math.min(w, h) * 0.034);
    far = layer((g) => {
      g.globalAlpha = 0.5;
      g.textAlign = "center";
      for (const [c, x, y, s] of FAR) {
        // Ninguna letra suelta cae sobre el titular.
        const size = s * Math.min(w, h) * 1.5;
        if (Math.abs(x * w - w / 2) < (block.w + size) / 2 && Math.abs(y * h - middle()) < (block.h + size) / 2) continue;
        g.font = `${size}px ${family}`; g.fillText(c, x * w, y * h + size / 4);
      }
    }, Math.min(w, h) * 0.02);
    const s = make(300, 300 * FRAME_RATIO + 60), g = s.getContext("2d")!;
    g.drawImage(image, 30, 30, 240, 240 * FRAME_RATIO);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = "#000";
    g.fillRect(0, 0, s.width, s.height);
    shadow = soften(s, 12);
  }

  function draw(now: number) {
    raf = 0;
    if (!alive || !title || !far || !shadow) return;
    const rect = track.getBoundingClientRect(), stick = canvas.getBoundingClientRect();
    const travel = Math.max(1, rect.height - stick.height), p = clamp((stick.top - rect.top) / travel);
    const zoom = clamp(p / 0.78), k = ease(zoom);
    const intro = out(clamp((now - born) / 1500));
    // Mientras el marco cruza la pantalla, el texto de abajo se retira para no quedar escrito encima.
    track.style.setProperty("--foot", Math.max(clamp(1 - zoom * 7), clamp((zoom - 0.84) / 0.16)).toFixed(3));
    px += (gx - px) * 0.14;
    py += (gy - py) * 0.14;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const lookX = (px / w) * 26, lookY = (py / h) * 18;
    const put = (c: HTMLCanvasElement, dx: number, dy: number) => ctx.drawImage(c, dx, dy, w, h);
    if (zoom >= 1) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      put(far.sharp, 0, 0);
      put(title.sharp, 0, 0);
    } else {
      const fw = Math.min(w * 0.88, h * 0.9, 900), fh = fw * FRAME_RATIO, lens = LENSES[1];
      // Escala a la que un solo cristal cubre toda la pantalla.
      const full = Math.hypot(w / 2 / (fw * 0.185), h / 2 / (fh * 0.34)) * 1.12;
      const s = Math.exp(Math.log(full) * k) * mix(1.25, 1, intro);
      const tilt = (mix(-0.5, 0, intro) + (px / w) * 0.22) * (1 - k);
      const restX = w / 2 + px + mix(-w * 1.1, 0, intro), restY = middle() + py + mix(h * 0.18, 0, intro);
      const ox = (lens.x - 0.5) * fw * s, oy = (lens.y - 0.5) * fh * s, m = ease(clamp(zoom * 1.35));
      const lx = mix(restX + (lens.x - 0.5) * fw * s, w / 2, m), ly = mix(restY, h / 2, m);
      const cx = lx - ox, cy = ly - oy;

      ctx.fillStyle = ORANGE;
      ctx.fillRect(0, 0, w, h);
      put(far.soft, -lookX, -lookY);
      put(title.soft, -lookX * 0.4, -lookY * 0.4);

      ctx.save();
      ctx.translate(cx, cy + 26 * s);
      ctx.rotate(tilt);
      ctx.globalAlpha = 0.34 * (1 - k);
      ctx.drawImage(shadow, (-fw * s * 1.25) / 2, (-fh * s * 1.6) / 2, fw * s * 1.25, fh * s * 1.6);
      ctx.restore();

      LENSES.forEach((l, i) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        ctx.scale(fw * s, fh * s);
        ctx.translate(-0.5, -0.5);
        ctx.clip(paths[i]);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, w, h);
        // El cristal agranda un poco lo que hay detrás, y deja de hacerlo al atravesarlo.
        const near = mix(1.09, 1, k), a = Math.cos(tilt), b = Math.sin(tilt), dx = (l.x - 0.5) * fw * s, dy = (l.y - 0.5) * fh * s;
        const mx = cx + dx * a - dy * b, my = cy + dx * b + dy * a;
        ctx.translate(mx, my);
        ctx.scale(near, near);
        ctx.translate(-mx, -my);
        put(far!.sharp, -lookX, -lookY);
        put(title!.sharp, -lookX * 0.4, -lookY * 0.4);
        // Reflejo verde del antirreflejo: una franja que se corre con el movimiento.
        const slide = mx - fw * s * 0.2 + (mx / w) * fw * s * 0.3, band = ctx.createLinearGradient(slide, my - fh * s * 0.4, slide + fw * s * 0.16, my + fh * s * 0.1);
        const glow = 0.3 * (1 - k);
        band.addColorStop(0, "rgba(88,207,151,0)");
        band.addColorStop(0.5, `rgba(88,207,151,${glow})`);
        band.addColorStop(1, "rgba(88,207,151,0)");
        ctx.fillStyle = band;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      });

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tilt);
      ctx.drawImage(image, (-fw * s) / 2, (-fh * s) / 2, fw * s, fh * s);
      ctx.restore();
    }
    if (intro < 1 || Math.abs(gx - px) + Math.abs(gy - py) > 0.4) ask();
  }
  const ask = () => { if (!raf && ready) raf = requestAnimationFrame(draw); };

  const aim = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" && !held) return;
    const box = canvas.getBoundingClientRect();
    gx = e.clientX - box.left - w / 2;
    gy = Math.min(h * 0.3, Math.max(-h * 0.3, e.clientY - box.top - middle()));
    ask();
  };
  const home = () => { gx = 0; gy = 0; ask(); };
  const down = (e: PointerEvent) => { if (e.pointerType !== "mouse") { held = true; window.clearTimeout(hold); } aim(e); };
  const up = (e: PointerEvent) => { if (e.pointerType === "mouse") return; held = false; window.clearTimeout(hold); hold = window.setTimeout(home, 900); };
  const leave = (e: PointerEvent) => { if (e.pointerType === "mouse") home(); };
  const resize = new ResizeObserver(() => { if (ready) { build(); ask(); } });

  image.src = frameSrc;
  Promise.all([image.decode(), document.fonts.load(`100px ${family}`, "MIRA").catch(() => null)]).then(() => {
    if (!alive) return;
    build();
    ready = true;
    // Si la persona vuelve con la página ya bajada, no se repite la entrada.
    born = canvas.getBoundingClientRect().top - track.getBoundingClientRect().top > 8 ? -1e6 : performance.now();
    canvas.dataset.ready = "true";
    resize.observe(canvas);
    ask();
  }).catch(() => { track.dataset.still = "true"; });
  window.addEventListener("scroll", ask, { passive: true });
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", aim);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", leave);
  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    window.clearTimeout(hold);
    resize.disconnect();
    window.removeEventListener("scroll", ask);
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", aim);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("pointerleave", leave);
  };
}
