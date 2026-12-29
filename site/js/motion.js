// Entrance animations: they play once, when the slide first comes into view. With reduced motion,
// or without IntersectionObserver, everything is shown in its final state straight away.
export const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// play(instant) runs once; instant is true when nothing should move.
export function whenSeen(node, play) {
  if (still() || !("IntersectionObserver" in window)) { play(true); return; }
  new IntersectionObserver((entries, io) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); play(false); }
  }, { threshold: 0.35 }).observe(node);
}

// Counts a number up to its value; show(x) writes it.
export function countUp(show, value, ms, delay = 0) {
  const began = performance.now() + delay;
  const step = (now) => {
    const p = Math.max(0, Math.min(1, (now - began) / ms));
    show(value * p);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
