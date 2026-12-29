// Fun facts from facts.json (templated by the pipeline, no AI).
// The biggest-team and single-author facts, side by side on the "Go big or go solo" slide.
import { el, fmt, googleUrl, slide } from "../util.js";
import { counter, whenSeen } from "../motion.js";

const FLOOD = 2600; // ms for the big team to fill its box

// One dot per author: a crowd pouring in on one card, a single dot on the other.
function crowd(n) {
  if (n === 1) return el("div", { class: "crowd crowd-solo", "aria-hidden": "true" }, el("i"));
  const canvas = el("canvas");
  const box = el("div", { class: "crowd", "aria-hidden": "true" }, canvas);
  let began = null; // null until seen; -Infinity once there's nothing left to play
  let frame = 0;
  const draw = () => {
    cancelAnimationFrame(frame);
    const w = box.clientWidth;
    const h = box.clientHeight;
    if (!w || began === null) return;
    const dpr = Math.max(2, window.devicePixelRatio || 1); // the dots are small, so always draw them sharp
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const g = canvas.getContext("2d");
    const rows = Math.max(1, Math.round(Math.sqrt((n * h) / w)));
    const cols = Math.ceil(n / rows);
    const [px, py] = [canvas.width / cols, canvas.height / rows];
    const size = Math.min(px, py) * 0.62;
    g.fillStyle = "#cfaf72";
    // They arrive from the left with a ragged edge.
    const order = Array.from({ length: n }, (_, i) => {
      const x = Math.floor(i / rows);
      const spread = Math.sin((i + 1) * 127.1) * 43758.5453;
      return [x, i % rows, x + (spread - Math.floor(spread)) * cols * 0.18];
    }).sort((a, b) => a[2] - b[2]);
    let done = 0;
    const step = (now) => {
      const p = Math.min(1, (now - began) / FLOOD);
      const upTo = Math.round(n * (1 - (1 - p) ** 3)); // same pace as the counter
      for (; done < upTo; done++) g.fillRect(order[done][0] * px, order[done][1] * py, size, size);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    step(performance.now());
  };
  whenSeen(box, (instant) => { began = instant ? -Infinity : performance.now(); draw(); });
  new ResizeObserver(draw).observe(box);
  return box;
}

function googleButton(title) {
  return el("a", { class: "button small", href: googleUrl(title), target: "_blank", rel: "noopener",
    "aria-label": `Search Google for ${title}` }, "Google it");
}

function contrastCard(f, kind) {
  return el("div", { class: `contrast-card contrast-${kind}` },
    counter("div", { class: "contrast-value" }, f.value, fmt, { ms: FLOOD }),
    el("div", { class: "contrast-label" }, f.label),
    crowd(f.value),
    ...(f.papers || []).map((p) => el("div", { class: "contrast-paper" },
      el("p", { class: "contrast-sentence" }, p.before || "", el("em", {}, `“${p.title}”`), p.after || ""),
      googleButton(p.title))));
}

function contrastSlide(big, solo, typical) {
  return slide("team-extremes", "Fun fact", "Go big or go solo",
    typical ? el("p", { class: "lede" }, `A typical research paper of ours has ${fmt(typical)} authors. Not these two.`) : null,
    el("div", { class: "contrast" },
      contrastCard(big, "big"),
      el("div", { class: "contrast-vs", "aria-hidden": "true" }, "vs"),
      contrastCard(solo, "solo")),
    el("p", { class: "section-note" }, "The largest and smallest author lists among this year's research papers. Each dot is one author."));
}

export function render(data, ctx) {
  const byId = Object.fromEntries((data?.facts || []).map((f) => [f.id, f]));
  const big = byId.biggest_team;
  const solo = byId.solo;
  return big?.value != null && solo?.value != null ? [contrastSlide(big, solo, ctx?.summary?.authors_per_paper?.median)] : [];
}
