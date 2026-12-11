// Horizontal story navigation, like a Wrapped deck: one slide per screen, side by side.
// Swiping and trackpad scrolling come from CSS scroll snapping on #story; this module adds
// Previous/Next buttons, a progress bar, arrow keys, and keeps the URL hash on the current slide.
import { el } from "./util.js";

export function initNav(story) {
  const slides = [...story.querySelectorAll(":scope > .slide")];
  if (!slides.length) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let current = 0;

  const segments = slides.map((s, i) => el("button", {
    class: "progress-seg", type: "button", "aria-label": `Go to slide ${i + 1}`,
  }, el("span")));
  const progress = el("nav", { class: "progress", "aria-label": "Slides" }, ...segments);

  const prev = el("button", { class: "nav-btn prev", type: "button", "aria-label": "Previous slide" }, "← Previous");
  const next = el("button", { class: "nav-btn next", type: "button", "aria-label": "Next slide" }, "Next →");
  const counter = el("span", { class: "nav-count", "aria-live": "polite" });
  const bar = el("div", { class: "nav-bar" }, prev, counter, next);
  document.body.append(progress, bar);

  function goTo(i, smooth = !reduced) {
    const target = Math.max(0, Math.min(slides.length - 1, i));
    story.scrollTo({ left: target * story.clientWidth, behavior: smooth ? "smooth" : "auto" });
  }

  function update(i) {
    current = i;
    segments.forEach((seg, j) => {
      seg.classList.toggle("done", j < i);
      seg.classList.toggle("active", j === i);
      if (j === i) seg.setAttribute("aria-current", "step"); else seg.removeAttribute("aria-current");
    });
    prev.disabled = i === 0;
    const last = i === slides.length - 1;
    next.textContent = last ? "Start over ↺" : "Next →";
    next.setAttribute("aria-label", last ? "Back to the first slide" : "Next slide");
    counter.textContent = `${i + 1} / ${slides.length}`;
    slides.forEach((s, j) => {
      s.toggleAttribute("inert", j !== i);
      s.setAttribute("aria-hidden", String(j !== i));
    });
    const hash = `#${slides[i].id}`;
    if (slides[i].id && location.hash !== hash) history.replaceState(null, "", hash);
  }

  // Track which slide is on screen, whether it got there by button, swipe or trackpad.
  let ticking = false;
  story.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const i = Math.round(story.scrollLeft / story.clientWidth);
      if (i !== current) update(i);
    });
  }, { passive: true });

  prev.addEventListener("click", () => goTo(current - 1));
  next.addEventListener("click", () => goTo(current === slides.length - 1 ? 0 : current + 1));
  segments.forEach((seg, i) => seg.addEventListener("click", () => goTo(i)));

  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    const move = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (move) { e.preventDefault(); goTo(current + move); }
    else if (e.key === "Home") { e.preventDefault(); goTo(0); }
    else if (e.key === "End") { e.preventDefault(); goTo(slides.length - 1); }
  });

  // In-page links to a slide (such as the intro's Start link) move sideways.
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a) return;
    const i = slides.findIndex((s) => `#${s.id}` === a.getAttribute("href"));
    if (i >= 0) { e.preventDefault(); goTo(i); }
  });

  // Keep the same slide in view when the window or phone orientation changes.
  window.addEventListener("resize", () => goTo(current, false));

  const start = Math.max(0, slides.findIndex((s) => `#${s.id}` === location.hash));
  update(start);
  goTo(start, false);
}
