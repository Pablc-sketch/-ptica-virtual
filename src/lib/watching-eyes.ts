// Los ojos del banner del probador siguen el cursor o el dedo.
export function startWatchingEyes(stage: HTMLElement): () => void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const pupils = [...stage.querySelectorAll<HTMLElement>(".eye-pupil")];
  let raf = 0, px = 0, py = 0, seen = false;
  const look = () => {
    raf = 0;
    for (const p of pupils) {
      const eye = p.parentElement!.getBoundingClientRect();
      const dx = px - (eye.left + eye.width / 2), dy = py - (eye.top + eye.height / 2), d = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, d / 220) * eye.width * 0.2;
      p.style.transform = `translate3d(${(dx / d) * reach}px,${(dy / d) * reach}px,0)`;
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!seen) return;
    px = e.clientX;
    py = e.clientY;
    if (!raf) raf = requestAnimationFrame(look);
  };
  const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; });
  watch.observe(stage);
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onMove, { passive: true });
  return () => {
    watch.disconnect();
    cancelAnimationFrame(raf);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onMove);
  };
}
