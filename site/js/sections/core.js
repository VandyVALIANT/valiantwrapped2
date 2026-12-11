// Headline slides from summary.json: total papers, impact tiles, document types chart.
import { el, fmt, pct, slide } from "../util.js";

function tile(value, label) {
  return el("div", { class: "tile" }, el("div", { class: "value" }, value), el("div", { class: "label" }, label));
}

export function render(s) {
  const out = [];
  out.push(el("section", { class: "slide", id: "numbers" },
    el("p", { class: "eyebrow" }, `${s.year} in numbers`),
    el("div", { class: "hero-number" }, fmt(s.publications)),
    el("p", { class: "hero-caption" }, `papers published by ${s.center_name} researchers in ${s.year}`)));

  const tiles = [
    tile(fmt(s.citations.total), "citations so far"),
    tile(fmt(s.distinct_venues), "journals and conferences"),
    tile(String(s.authors_per_paper.median), "authors on a typical paper"),
  ];
  if (s.open_access) tiles.push(tile(pct(s.open_access.share), "free to read (open access)"));
  if (s.members) tiles.push(tile(fmt(s.members.multi_member_publications), "papers with 2+ VALIANT members"));
  out.push(slide("impact", "Impact and teamwork", "Making it count", el("div", { class: "tiles" }, ...tiles)));

  out.push(slide("types", "What we wrote", "Papers by type",
    el("div", { class: "chart", id: "chart-types", role: "img",
      "aria-label": s.document_types.map((d) => `${d.type}: ${d.count}`).join(", ") })));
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
