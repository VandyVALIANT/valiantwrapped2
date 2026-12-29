// Headline slides from summary.json: total papers and pace (with the papers-by-type chart under it), impact tiles.
import { el, fmt, pct, slide } from "../util.js";

function tile(value, label) {
  return el("div", { class: "tile" }, el("div", { class: "value" }, value), el("div", { class: "label" }, label));
}

// Each number here appears once on the whole site: the fun facts and feature slides
// show other numbers (see pipeline/facts.py).
export function render(s, { teamSizeTile = true } = {}) {
  const out = [];
  const through = s.pace.through
    ? new Date(`${s.pace.through}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })
    : null;
  const shortForm = s.short_form_publications;
  out.push(el("section", { class: "slide", id: "numbers" },
    el("p", { class: "eyebrow" }, `${s.year} in numbers`),
    el("div", { class: "hero-number" }, fmt(s.publications)),
    el("p", { class: "hero-caption" }, `papers published by ${s.center_name} researchers in ${s.year}`),
    s.pace.per_week
      ? el("p", { class: "hero-sub" },
          `That's about ${s.pace.per_week.toFixed(1)} a week${through && s.pace.weeks < 52 ? `, through ${through}` : ""}.`)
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

  const tiles = [tile(fmt(s.citations.total), "citations so far")];
  if (s.open_access) tiles.push(tile(pct(s.open_access.share), "of research papers free to read (open access)"));
  if (teamSizeTile && s.authors_per_paper.median) tiles.push(tile(String(s.authors_per_paper.median), "authors on a typical research paper"));
  out.push(slide("impact", "Impact", "Making it count", el("div", { class: "tiles" }, ...tiles)));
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
  chart.setOption({
    grid: { left: 8, right: 48, top: 8, bottom: 8, containLabel: true },
    tooltip: { trigger: "item", formatter: (p) => `${p.name}: ${fmt(p.value)} papers` },
    xAxis: { type: "value", show: false },
    yAxis: { type: "category", data: rows.map((d) => d.type), axisLine: { show: false },
      axisTick: { show: false }, axisLabel: { color: ink, fontSize: 14 } },
    series: [{ type: "bar", data: rows.map((d) => d.count), barMaxWidth: 28,
      itemStyle: { color: accent, borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: "right", color: ink, fontSize: 14 } }],
  });
  window.addEventListener("resize", () => chart.resize());
}
