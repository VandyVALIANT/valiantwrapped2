// Headline slides from summary.json: total papers and pace (with the papers-by-type chart under it), then impact.js.
import { el, fmt } from "../util.js";
import { counter, growBars } from "../motion.js";
import * as impact from "./impact.js";

// Each number here appears once on the whole site: the fun facts and feature slides
// show other numbers (see pipeline/facts.py).
export function render(s, { teamSize = true } = {}) {
  const out = [];
  const through = s.pace.through
    ? new Date(`${s.pace.through}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })
    : null;
  const shortForm = s.short_form_publications;
  out.push(el("section", { class: "slide", id: "numbers" },
    el("p", { class: "eyebrow" }, `${s.year} in numbers`),
    counter("div", { class: "hero-number" }, s.publications, fmt, { ms: 1800 }),
    el("p", { class: "hero-caption" }, `papers published by ${s.center_name} researchers in ${s.year}`),
    s.pace.per_week
      ? el("p", { class: "hero-sub" },
          "That's about ", counter("span", { class: "pace" }, s.pace.per_week, (x) => x.toFixed(1), { ms: 1800 }), ` a week${through && s.pace.weeks < 52 ? `, through ${through}` : ""}.`)
      : null,
    // "Papers by type" is a subsection of the total, not a slide of its own.
    el("div", { class: "subsection", id: "types" },
      el("h3", {}, "Papers by type"),
      el("div", { class: "chart chart-compact", id: "chart-types", role: "img",
        "aria-label": s.document_types.map((d) => `${d.type}: ${d.count}`).join(", ") }),
      shortForm
        ? el("p", { class: "section-note" },
            `${fmt(s.research_publications)} are research papers. Editorials, notes and letters count in the `,
            `totals, but not in the journals, subjects, open access or top authors.`)
        : null)));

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
      axisTick: { show: false }, axisLabel: { color: ink, fontSize: 14 } },
    series: [{ type: "bar", barMaxWidth: 28,
      itemStyle: { color: accent, borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: "right", color: ink, fontSize: 14 } }],
  }, "xAxis", rows.map((d) => d.count), { lastFirst: true }); // rows run bottom to top
  window.addEventListener("resize", () => chart.resize());
}
