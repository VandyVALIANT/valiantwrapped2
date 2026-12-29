// "Making it count": citations as sound carrying from a speaker (one dot each) and open access as a
// shelf (one spine per research paper, lit when it's free to read). Numbers from summary.json.
import { el, fmt, pct, slide } from "../util.js";
import { still, whenSeen } from "../motion.js";

const GOLD = "#cfaf72";
const INK = "#f5f2ea";
const DARK = "#3a3630";
// Same scatter on every visit.
const rand = (i) => { const x = Math.sin((i + 1) * 127.1) * 43758.5453; return x - Math.floor(x); };

// A canvas that plays for `seconds`, then rests. draw(g, w, h, t) paints the moment t.
function stage(cls, label, seconds, draw, onTime) {
  const canvas = el("canvas", { "aria-hidden": "true" });
  const box = el("div", { class: `impact-stage ${cls}`, role: "img", "aria-label": label }, canvas);
  const g = canvas.getContext("2d");
  let t = 0;
  let frame = 0;
  const paint = () => {
    const w = box.clientWidth;
    const h = box.clientHeight;
    if (!w) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    draw(g, w, h, t);
    g.globalAlpha = 1;
  };
  const play = (from = 0) => {
    cancelAnimationFrame(frame);
    const began = performance.now() - from * 1000;
    const step = (now) => {
      t = Math.max(0, Math.min(seconds, (now - began) / 1000));
      onTime?.(t);
      paint();
      if (t < seconds) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };
  new ResizeObserver(paint).observe(box);
  whenSeen(box, (instant) => { if (instant) { t = seconds; onTime?.(t); paint(); } else play(); });
  return { box, play };
}

const SPREAD = 2.4; // seconds for the dots to arrive
const RIPPLE = 1.6; // then one ripple through them

function citations(total) {
  const value = el("div", { class: "impact-value", "aria-live": "off" }, fmt(total));
  const dots = (R, r0) => { // rows of dots in a half circle, evenly spaced
    const gap = Math.sqrt((Math.PI / 2) * (R * R - r0 * r0) / Math.max(1, total));
    const rows = Math.max(1, Math.round((R - r0) / gap));
    const radius = Array.from({ length: rows }, (_, k) => r0 + ((k + 0.5) * (R - r0)) / rows);
    const sum = radius.reduce((a, b) => a + b, 0);
    const out = [];
    let share = 0;
    radius.forEach((r) => {
      share += r / sum;
      const upTo = Math.round(total * share);
      const n = upTo - out.length;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * ((i + 0.5) / n);
        out.push([-Math.cos(a) * r, -Math.sin(a) * r, r]);
      }
    });
    return { out, size: Math.max(0.8, Math.min(3.4, gap * 0.3)) };
  };
  let cache = null;
  const { box, play } = stage("impact-sound", `${fmt(total)} dots spreading out from a speaker, one per citation`,
    SPREAD + RIPPLE, (g, w, h, t) => {
      const base = h - 8;
      const R = Math.min(w / 2, base) - 4;
      const r0 = R * 0.2;
      if (cache?.R !== R) cache = { R, ...dots(R, r0) };
      const front = r0 + (R - r0) * Math.min(1, t / SPREAD);
      const ripple = t > SPREAD ? r0 + (R - r0 + 30) * ((t - SPREAD) / RIPPLE) : -99;
      for (const [x, y, r] of cache.out) {
        if (r > front) continue;
        const near = Math.max(0, 1 - Math.abs(r - ripple) / 22, t < SPREAD ? 1 - (front - r) / 26 : 0);
        g.globalAlpha = 0.75 + 0.25 * near;
        g.fillStyle = near > 0.35 ? INK : GOLD;
        g.beginPath();
        g.arc(w / 2 + x, base + y, cache.size * (1 + 0.6 * near), 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
      [[0.8, DARK], [0.55, "#1a1a1a"], [0.25, GOLD]].forEach(([k, fill]) => {
        g.fillStyle = fill;
        g.beginPath();
        g.arc(w / 2, base, r0 * k, Math.PI, 0);
        g.fill();
      });
    }, (t) => { value.textContent = fmt(Math.round(total * Math.min(1, t / SPREAD))); });
  const again = el("button", { type: "button", class: "story-choice impact-again" }, "Turn it up");
  again.addEventListener("click", () => play(SPREAD));
  return el("div", { class: "impact-panel" }, value,
    el("p", { class: "impact-label" }, "citations so far"), box,
    el("p", { class: "impact-key" }, "Each dot is one citation, a paper pointing back to ours."),
    still() ? null : again);
}

const FILL = 2.6;

function openAccess({ share, count, of }) {
  // Which spines are lit is only a scatter: they stand for papers, not for particular ones.
  const lit = new Set(Array.from({ length: of }, (_, i) => i).sort((a, b) => rand(a) - rand(b)).slice(0, count));
  const value = el("div", { class: "impact-value", "aria-live": "off" }, pct(share));
  const { box } = stage("impact-shelf", `${fmt(of)} books on shelves, ${fmt(count)} of them lit`, FILL + 0.4, (g, w, h, t) => {
    const shelves = Math.max(3, Math.ceil((of * 4.4) / w));
    const per = Math.ceil(of / shelves);
    const pitch = w / per;
    const tall = h / shelves;
    for (let i = 0; i < of; i++) {
      const row = Math.floor(i / per);
      const x = (i % per) * pitch;
      const height = (tall - 9) * (0.68 + 0.32 * rand(i * 3 + 1));
      const on = lit.has(i) ? Math.max(0, Math.min(1, (t - (i / of) * FILL) / 0.35)) : 0;
      const y = (row + 1) * tall - 4 - height;
      g.globalAlpha = 1;
      g.fillStyle = DARK;
      g.fillRect(x, y, pitch * 0.74, height);
      if (on) {
        g.globalAlpha = on * (0.7 + 0.3 * rand(i * 7 + 2));
        g.fillStyle = on < 1 ? INK : GOLD;
        g.fillRect(x, y, pitch * 0.74, height);
      }
    }
    g.globalAlpha = 1;
    g.fillStyle = "#57503f";
    for (let r = 1; r <= shelves; r++) g.fillRect(0, r * tall - 4, w, 2);
  }, (t) => { value.textContent = pct(share * Math.min(1, t / FILL)); });
  return el("div", { class: "impact-panel" }, value,
    el("p", { class: "impact-label" }, "of research papers free to read (open access)"), box,
    el("p", { class: "impact-key" }, `Each book is one of our ${fmt(of)} research papers. The lit ones are open to anyone.`));
}

// authors: the typical team size, only when no other slide tells it (see app.js).
export function render(s, authors) {
  return slide("impact", "Impact", "Making it count",
    el("div", { class: "impact" }, citations(s.citations.total), s.open_access ? openAccess(s.open_access) : null),
    authors ? el("p", { class: "impact-key" }, `A typical research paper of ours has ${fmt(authors)} authors.`) : null);
}
