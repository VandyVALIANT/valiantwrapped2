// Entrance animations: they play once, when the slide first comes into view. With reduced motion,
// or without IntersectionObserver, everything is shown in its final state straight away.
import { el } from "./util.js";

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

// A number that counts up from zero when it comes into view. aria-live is off so screen readers
// don't read out every step.
export function counter(tag, attrs, value, format, { ms = 1400, delay = 0 } = {}) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries({ "aria-live": "off", ...attrs })) node.setAttribute(k, v);
  const show = (x) => { node.textContent = format(x); };
  const whole = Number.isInteger(value);
  // Fast at first, then slowing into the final number.
  const ease = (x) => { const v = value * (1 - (1 - x / value) ** 3); return whole ? Math.round(v) : v; };
  show(still() || !value ? value : 0);
  if (value) whenSeen(node, (instant) => (instant ? show(value) : countUp((x) => show(ease(x)), value, ms, delay)));
  return node;
}

// Bars that grow from zero, one after another, with their labels counting along. option holds one
// bar series without data; axis names the value axis ("xAxis" or "yAxis").
export function growBars(node, chart, option, axis, values, { ms = 1100, stagger = 90, lastFirst = false } = {}) {
  const [series] = option.series;
  const fixed = { ...option, [axis]: { ...option[axis], min: 0, max: Math.max(...values) } };
  const label = { ...series.label, valueAnimation: true };
  const at = (data) => ({ ...fixed, series: [{ ...series, label, data }] });
  if (still()) { chart.setOption({ ...at(values), animation: false }); return; }
  chart.setOption({ ...at(values.map(() => 0)), animationDuration: 0, animationDurationUpdate: ms,
    animationEasingUpdate: "cubicOut", animationDelayUpdate: (i) => (lastFirst ? values.length - 1 - i : i) * stagger });
  whenSeen(node, () => chart.setOption({ series: [{ data: values }] }));
}

// A canvas that plays for `seconds`, then rests. draw(g, w, h, t) paints the moment t.
export function canvasStage(cls, label, seconds, draw, onTime) {
  const canvas = el("canvas", { "aria-hidden": "true" });
  const box = el("div", { class: `canvas-stage ${cls}`, role: "img", "aria-label": label }, canvas);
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
  return { box, play, paint };
}
