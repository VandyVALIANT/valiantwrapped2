// Headline slides from summary.json: total papers and pace, papers by type, then impact.js.
import { el, fmt, slide } from "../util.js";
import { canvasStage, counter, growBars } from "../motion.js";
import * as impact from "./impact.js";

const COUNT = 2400; // ms for the total to count up

// The year's papers land one by one, at the same pace as the count. The sheet under the pointer lifts.
function sheets(n) {
  const at = { x: -999, y: -999 };
  const { box, paint } = canvasStage("sheets", `${fmt(n)} sheets of paper, one per publication`, COUNT / 1000 + 0.5, (g, w, h, t) => {
    // The widest grid of cells (3 wide, 4 tall) that holds every sheet.
    let cols = Math.max(1, Math.floor(Math.sqrt((n * w * 4) / (h * 3))));
    while (Math.ceil(n / cols) * (w / cols) * (4 / 3) > h) cols += 1;
    const cw = w / cols;
    const ch = cw * (4 / 3);
    for (let i = 0; i < n; i++) {
      // When the eased count reaches sheet i.
      const lands = (COUNT / 1000) * (1 - (1 - i / n) ** (1 / 3));
      const p = Math.max(0, Math.min(1, (t - lands) / 0.45));
      if (!p) break;
      const x = ((i % cols) + 0.5) * cw;
      const y = (Math.floor(i / cols) + 0.5) * ch;
      const near = Math.max(0, 1 - Math.hypot(x - at.x, y - at.y) / (cw * 2.6));
      const size = cw * (0.72 + 0.4 * near);
      const tilt = Math.sin(i * 12.9) * (0.08 + 0.5 * (1 - p));
      g.save();
      g.globalAlpha = p;
      g.translate(x, y - (1 - p) * 60 - near * 5);
      g.rotate(tilt);
      g.fillStyle = near > 0.05 || p < 1 ? "#f5f2ea" : "#cfaf72";
      g.fillRect(-size / 2, -size * 0.65, size, size * 1.3);
      g.fillStyle = "rgba(13, 13, 13, .55)";
      for (let k = 0; k < 3; k++) g.fillRect(-size * 0.3, size * (-0.36 + k * 0.28), size * (k === 2 ? 0.36 : 0.6), size * 0.08);
      g.restore();
    }
  });
  const move = (e) => {
    const r = box.getBoundingClientRect();
    at.x = e.clientX - r.left;
    at.y = e.clientY - r.top;
    requestAnimationFrame(paint);
  };
  box.addEventListener("pointermove", move);
  box.addEventListener("pointerdown", move);
  box.addEventListener("pointerleave", () => { at.x = at.y = -999; requestAnimationFrame(paint); });
  return box;
}

// Each number here appears once on the whole site: the fun facts and feature slides
// show other numbers (see pipeline/facts.py).
export function render(s, { teamSize = true } = {}) {
  const out = [];
  const through = s.pace.through
    ? new Date(`${s.pace.through}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })
    : null;
  const shortForm = s.short_form_publications;
  out.push(el("section", { class: "slide", id: "numbers" },
    el("p", { class: "eyebrow" }, "Our year in review"),
    counter("div", { class: "hero-number" }, s.publications, fmt, { ms: COUNT }),
    el("p", { class: "hero-caption" }, `papers published by ${s.center_name} researchers in ${s.year}`),
    s.pace.per_week
      ? el("p", { class: "hero-sub" },
          "That's about ", counter("span", { class: "pace" }, s.pace.per_week, (x) => x.toFixed(1), { ms: COUNT }), ` a week${through && s.pace.weeks < 52 ? `, through ${through}` : ""}.`)
      : null,
    sheets(s.publications),
    el("p", { class: "impact-key" }, "Each sheet is one paper.")));

  out.push(slide("types", "What we made", "Papers by type",
    el("div", { class: "chart", id: "chart-types", role: "img",
      "aria-label": s.document_types.map((d) => `${d.type}: ${d.count}`).join(", ") }),
    shortForm
      ? el("p", { class: "section-note" },
          `${fmt(s.research_publications)} are research papers. Editorials, notes and letters count in the `,
          `total, but not in the journals, subjects, open access or top authors.`)
      : null));

  out.push(impact.render(s, teamSize ? s.authors_per_paper.median : null));
  return out;
}

export function drawCharts(s) {
  const node = document.getElementById("chart-types");
  if (!node || !window.echarts) return;
  const css = getComputedStyle(document.documentElement);
  const ink = css.getPropertyValue("--ink-muted").trim();
  const accent = css.getPropertyValue("--accent").trim();
  const rows = [...s.document_types].reverse();
  const chart = window.echarts.init(node, null, { renderer: "svg" });
  growBars(node, chart, {
    grid: { left: 8, right: 48, top: 8, bottom: 8, containLabel: true },
    tooltip: { trigger: "item", formatter: (p) => `${p.name}: ${fmt(p.value)} papers` },
    xAxis: { type: "value", show: false },
    yAxis: { type: "category", data: rows.map((d) => d.type), axisLine: { show: false },
      axisTick: { show: false }, axisLabel: { color: ink, fontSize: 16 } },
    series: [{ type: "bar", barMaxWidth: 34,
      itemStyle: { color: accent, borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: "right", color: ink, fontSize: 16 } }],
  }, "xAxis", rows.map((d) => d.count), { lastFirst: true, ms: 1500, stagger: 160 }); // rows run bottom to top
  window.addEventListener("resize", () => chart.resize());
}
