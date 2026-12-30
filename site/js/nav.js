// Story navigation, like a Wrapped deck: one slide per screen.
// Two layouts: "horizontal" (slides side by side, for desktops) and "vertical" (slides stacked,
// moving up, for phones). The layout is picked from the screen size unless the
// visitor chooses one with the toggle, which is remembered in localStorage.
// With a mouse, trackpad scrolling comes from CSS scroll snapping on #story. On touch screens a finger
// never changes the slide, only the buttons do: slides are moved with classes (see data-paged in
// styles.css) and not by scrolling, which Safari on iPhone refused once swiping was off. This module adds
// Previous/Next buttons, a progress bar, arrow keys, and keeps the URL hash on the current slide.
import { el } from "./util.js";
import { slideShown } from "./stats.js";

const STORAGE_KEY = "valiant-wrapped-layout";
const PHONE = window.matchMedia("(max-width: 700px), (pointer: coarse) and (max-width: 900px)");

function savedLayout() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "horizontal" || v === "vertical" ? v : null;
  } catch { return null; }
}

function autoLayout() { return PHONE.matches ? "vertical" : "horizontal"; }

// Set the layout class as early as possible so the intro does not jump.
export function applyInitialLayout() {
  document.documentElement.dataset.layout = savedLayout() || autoLayout();
  if (window.matchMedia("(pointer: coarse)").matches) {
    document.documentElement.dataset.paged = "";
    document.documentElement.classList.add("jump"); // no sliding until the visitor turns a page
  }
}

// storyline: { strip, onSlide } from story.js, the clue meter and lead-in line shown with the buttons.
export function initNav(story, storyline = null) {
  const slides = [...story.querySelectorAll(":scope > .slide")];
  if (!slides.length) return;
  const root = document.documentElement;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const paged = "paged" in root.dataset;
  const vertical = () => root.dataset.layout === "vertical";
  let current = 0;

  const segments = slides.map((s, i) => el("button", {
    class: `progress-seg${"chapterStart" in s.dataset ? " chapter-start" : ""}`, type: "button",
    "aria-label": `Go to slide ${i + 1}${s.dataset.chapter ? `, ${s.dataset.chapter}` : ""}`,
  }, el("span")));
  const progress = el("nav", { class: "progress", "aria-label": "Slides" }, ...segments);

  const prev = el("button", { class: "nav-btn prev", type: "button", "aria-label": "Previous slide" });
  const next = el("button", { class: "nav-btn next", type: "button" });
  const counter = el("span", { class: "nav-count", "aria-live": "polite" });
  const modeBtns = {
    horizontal: el("button", { class: "mode-btn", type: "button", "data-mode": "horizontal",
      title: "Desktop layout: slides move sideways", "aria-label": "Desktop layout, slides move sideways" }, "⇆"),
    vertical: el("button", { class: "mode-btn", type: "button", "data-mode": "vertical",
      title: "Phone layout: slides move up", "aria-label": "Phone layout, slides move up" }, "⇅"),
  };
  const toggle = el("div", { class: "mode-toggle", role: "group", "aria-label": "Layout" },
    modeBtns.horizontal, modeBtns.vertical);
  const bar = el("div", { class: "nav-bar" }, prev,
    el("div", { class: "nav-center" }, counter, toggle), next);
  const placeStrip = () => {
    if (storyline) (vertical() ? bar.querySelector(".nav-center") : bar).prepend(storyline.strip);
  };
  placeStrip();
  document.body.append(progress, bar);

  const offset = (s) => (vertical() ? s.offsetTop : s.offsetLeft);

  function goTo(i, smooth = !reduced) {
    const target = Math.max(0, Math.min(slides.length - 1, i));
    if (paged) {
      if (target !== current) slides[target].scrollTop = 0; // start a tall slide from its top
      root.classList.toggle("jump", !smooth);
      update(target);
      return;
    }
    const pos = offset(slides[target]);
    story.scrollTo({ [vertical() ? "top" : "left"]: pos, behavior: smooth ? "smooth" : "auto" });
  }

  // Next would skip whatever is below the fold on a tall slide, so on touch screens say there is more.
  const more = el("button", { class: "nav-more", type: "button", hidden: "" }, "More below ↓");
  const showMore = () => {
    const s = slides[current];
    more.hidden = s.scrollHeight - s.clientHeight - s.scrollTop < 60;
  };
  if (paged) {
    more.addEventListener("click", () => {
      const s = slides[current];
      s.scrollBy({ top: s.clientHeight * 0.6, behavior: reduced ? "auto" : "smooth" });
    });
    const grown = "ResizeObserver" in window ? new ResizeObserver(showMore) : null; // charts and answers can make a slide taller
    slides.forEach((s) => {
      s.addEventListener("scroll", showMore, { passive: true });
      [s, ...s.children].forEach((c) => grown?.observe(c));
    });
    bar.append(more);
  }

  // The slide that fills the middle of the screen counts as the current one.
  function visibleIndex() {
    const mid = vertical() ? story.scrollTop + story.clientHeight / 2 : story.scrollLeft + story.clientWidth / 2;
    let i = 0;
    slides.forEach((s, j) => { if (offset(s) <= mid) i = j; });
    return i;
  }

  function labels() {
    const v = vertical();
    const last = current === slides.length - 1;
    prev.textContent = v ? "↑ Previous" : "← Previous";
    next.textContent = last ? "Start over ↺" : v ? "Next ↓" : "Next →";
    next.setAttribute("aria-label", last ? "Back to the first slide" : "Next slide");
    for (const [mode, btn] of Object.entries(modeBtns)) btn.setAttribute("aria-pressed", String(root.dataset.layout === mode));
    const hint = document.querySelector(".scroll-hint");
    if (hint) hint.textContent = v ? "Start ↓" : "Start →";
  }

  function update(i) {
    current = i;
    segments.forEach((seg, j) => {
      seg.classList.toggle("done", j < i);
      seg.classList.toggle("active", j === i);
      if (j === i) seg.setAttribute("aria-current", "step"); else seg.removeAttribute("aria-current");
    });
    prev.disabled = i === 0;
    counter.textContent = `${i + 1} / ${slides.length}`;
    // Sideways, only the current slide is on screen, so keep Tab and screen readers on it.
    // Stacked, the next slide can peek in, so leave every slide reachable.
    slides.forEach((s, j) => {
      const hide = (paged || !vertical()) && j !== i;
      s.classList.toggle("current", j === i);
      s.classList.toggle("before", j < i);
      s.toggleAttribute("inert", hide);
      if (hide) s.setAttribute("aria-hidden", "true"); else s.removeAttribute("aria-hidden");
    });
    labels();
    if (paged) showMore();
    storyline?.onSlide(i);
    slideShown(slides[i].id);
    const hash = `#${slides[i].id}`;
    if (slides[i].id && location.hash !== hash) history.replaceState(null, "", hash);
  }

  function setLayout(mode, remember) {
    if (remember) { try { localStorage.setItem(STORAGE_KEY, mode); } catch { /* private mode */ } }
    if (root.dataset.layout === mode) return;
    const keep = current;
    root.dataset.layout = mode;
    placeStrip();
    update(keep);
    goTo(keep, false);
    // Charts size themselves on resize; the slide box may have changed.
    window.dispatchEvent(new Event("resize"));
  }

  // Track which slide is on screen, whether it got there by button, swipe or trackpad.
  let ticking = false;
  story.addEventListener("scroll", () => {
    if (paged || ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const i = visibleIndex();
      if (i !== current) update(i);
    });
  }, { passive: true });

  prev.addEventListener("click", () => goTo(current - 1));
  next.addEventListener("click", () => goTo(current === slides.length - 1 ? 0 : current + 1));
  segments.forEach((seg, i) => seg.addEventListener("click", () => goTo(i)));
  for (const [mode, btn] of Object.entries(modeBtns)) btn.addEventListener("click", () => setLayout(mode, true));

  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    // Up/Down arrows stay native so a long slide can still be read line by line.
    const move = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (move) { e.preventDefault(); goTo(current + move); }
    else if (e.key === "Home") { e.preventDefault(); goTo(0); }
    else if (e.key === "End") { e.preventDefault(); goTo(slides.length - 1); }
  });

  // The opening page's Start link goes to whichever slide comes second.
  const hint = document.querySelector(".scroll-hint");
  if (hint && slides[1]) hint.setAttribute("href", `#${slides[1].id}`);

  // In-page links to a slide (such as the intro's Start link) use the same navigation.
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a) return;
    const i = slides.findIndex((s) => `#${s.id}` === a.getAttribute("href"));
    if (i >= 0) { e.preventDefault(); goTo(i); }
  });

  // With no saved choice, follow the screen size (for example when a tablet rotates).
  PHONE.addEventListener("change", () => { if (!savedLayout()) setLayout(autoLayout(), false); });

  // Keep the same slide in view when the window or phone orientation changes.
  window.addEventListener("resize", () => goTo(current, false));

  const start = Math.max(0, slides.findIndex((s) => `#${s.id}` === location.hash));
  update(start);
  goTo(start, false);
}
