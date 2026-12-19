import confetti from "canvas-confetti";

export function celebrateProbe(badge: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = badge.getBoundingClientRect();
  const viewport = badge.closest('[data-slot="scroll-area-viewport"]')?.getBoundingClientRect();
  if (box.bottom <= (viewport?.top ?? 0) || box.top >= (viewport?.bottom ?? window.innerHeight)) return;

  const canvas = document.createElement("canvas");
  canvas.className = "probe-celebration";
  canvas.width = 320;
  canvas.height = 280;
  canvas.style.left = box.left + box.width / 2 + "px";
  canvas.style.top = box.top + box.height / 2 + "px";
  canvas.setAttribute("aria-hidden", "true");
  // Keep particles outside the scroll area so they cannot expand its overflow.
  document.body.append(canvas);
  const fire = confetti.create(canvas, { useWorker: false, disableForReducedMotion: true });
  function stop() {
    fire.reset();
    canvas.remove();
    window.removeEventListener("scroll", stop, true);
    window.removeEventListener("resize", stop);
  }
  window.addEventListener("scroll", stop, { capture: true, once: true });
  window.addEventListener("resize", stop, { once: true });
  void fire({
    particleCount: 32, spread: 100, startVelocity: 13, decay: 0.9,
    gravity: 0.65, ticks: 60, scalar: 0.65, shapes: ["square", "circle"],
    colors: ["#22885a", "#63bd91", "#6a98e8", "#ecc575"], origin: { x: 0.5, y: 0.5 },
  })?.then(stop);
  return stop;
}
