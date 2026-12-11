// Section for data/top_subjects.json. With keyword themes it draws a chord diagram: each arc is a
// theme, each ribbon the papers two themes share. With Scopus subject areas (no per-paper overlap
// available) it falls back to ranked bars.
import { comingSoon, el, fmt, pct, slide } from "../util.js";

export const NAME = "top_subjects";

const EYEBROW = "What we studied";

// Dark-surface categorical slots, ordered so neighbouring arcs stay apart for colour-blind readers
// (checked with the dataviz palette validator). Gold first, for VALIANT.
const COLORS = ["#d28e05", "#338ced", "#e76624", "#9887ef", "#00a888"];

const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status === "unavailable") {
    return slide(NAME, EYEBROW, title, el("p", { class: "lede" }, data.reason || "Not available for this export."));
  }
  if (data?.status !== "ready" || !data.items?.length) return slide(NAME, EYEBROW, title, comingSoon(title));
  if (data.overlap?.pairs?.length) return chordSlide(data, title);
  return barsSlide(data, title);
}

// ---- Chord diagram: how the top themes overlap ----

function chordSlide(data, title) {
  const { items, overlap } = data;
  const color = new Map(items.map((d, i) => [d.name, COLORS[i % COLORS.length]]));
  const top = overlap.pairs[0];
  const chartNode = el("div", { class: "chart subjects-chord", role: "img",
    "aria-label": `Chord diagram of how the top ${items.length} themes share papers. ` +
      overlap.pairs.map((p) => `${p.a} and ${p.b}: ${p.count} papers`).join("; ") + "." });

  const legend = el("ol", { class: "subjects-legend" }, ...items.map((d, i) => {
    const li = el("li", { tabindex: "0", "data-name": d.name },
      el("span", { class: "swatch", style: `background:${color.get(d.name)}`, "aria-hidden": "true" }),
      el("span", { class: "subjects-legend-name" }, d.name),
      el("span", { class: "subjects-legend-count" }, `${fmt(d.count)} papers`, el("small", {}, ` ${pct(d.share)}`)),
      el("span", { class: "subjects-legend-only" },
        d.count - d.only === 0 ? "No papers shared with the other four"
          : `${fmt(d.count - d.only)} shared with another top theme`));
    const on = () => focusTheme(chartNode, i, true);
    const off = () => focusTheme(chartNode, i, false);
    li.addEventListener("mouseenter", on);
    li.addEventListener("focus", on);
    li.addEventListener("mouseleave", off);
    li.addEventListener("blur", off);
    return li;
  }));

  drawWhenVisible(chartNode, () => drawChord(chartNode, data, color));
  return slide(NAME, EYEBROW, title,
    el("div", { class: "subjects-overlap" },
      el("p", { class: "subjects-lede" },
        el("strong", { class: "accent" }, pct(overlap.multi / overlap.papers)),
        ` of our papers in these themes cross into another one. The biggest crossover: `,
        el("strong", {}, plural(top.count, "paper", "papers")),
        ` are both ${top.a.toLowerCase()} and ${top.b.toLowerCase()}.`),
      chartNode,
      el("div", { class: "subjects-side" },
        legend,
        el("p", { class: "section-note" },
          `Each arc is a theme and each ribbon the papers two themes share; wider means more. ` +
          `Hover over or tap the diagram for counts. ${fmt(overlap.multi)} of the ${fmt(overlap.papers)} papers ` +
          `in these five themes are in two or more. ${data.note || ""}`))));
}

function focusTheme(chartNode, index, on) {
  const chart = window.echarts?.getInstanceByDom(chartNode);
  if (!chart) return;
  chart.dispatchAction({ type: on ? "highlight" : "downplay", seriesIndex: 0, dataType: "node", dataIndex: index });
  chart.dispatchAction(on ? { type: "showTip", seriesIndex: 0, dataType: "node", dataIndex: index } : { type: "hideTip" });
}

function drawChord(node, data, color) {
  const css = getComputedStyle(document.documentElement);
  const ink = css.getPropertyValue("--ink").trim();
  const muted = css.getPropertyValue("--ink-muted").trim();
  const surface = css.getPropertyValue("--surface").trim();
  const bg = css.getPropertyValue("--bg").trim();
  const { items, overlap } = data;
  const byName = new Map(items.map((d) => [d.name, d]));
  const small = node.clientWidth < 520;

  const nodeTip = (d) => {
    const pairs = overlap.pairs.filter((p) => p.a === d.name || p.b === d.name)
      .map((p) => [p.a === d.name ? p.b : p.a, p.count]);
    const rows = pairs.map(([other, n]) =>
      `<tr><td style="padding-right:12px">${esc(other)}</td><td style="text-align:right;color:${muted}">${fmt(n)}</td></tr>`).join("");
    return `<b>${esc(d.name)}</b> <span style="color:${muted}">· ${plural(d.count, "paper", "papers")} (${pct(d.share)})</span>` +
      `<div style="margin:6px 0 2px;color:${muted};font-size:12px;text-transform:uppercase;letter-spacing:.08em">Papers shared with</div>` +
      `<table style="border-collapse:collapse">${rows}</table>` +
      `<div style="color:${muted};margin-top:4px">${plural(d.only, "paper", "papers")} in this theme alone</div>`;
  };

  const chart = window.echarts.init(node, null, { renderer: "svg" });
  chart.setOption({
    tooltip: {
      confine: true, backgroundColor: surface, borderColor: "#333", textStyle: { color: ink },
      extraCssText: "max-width:320px;white-space:normal",
      formatter: (p) => p.dataType === "edge"
        ? `<b>${plural(p.data.value, "paper", "papers")}</b> are both<br>${esc(p.data.source)}<br>and ${esc(p.data.target)}`
        : nodeTip(byName.get(p.name)),
    },
    series: [{
      type: "chord", startAngle: 90, padAngle: 3, minAngle: 8,
      left: small ? 8 : 120, right: small ? 8 : 120, top: small ? 8 : 40, bottom: small ? 8 : 40,
      itemStyle: { borderColor: bg, borderWidth: 2, borderRadius: 4 },
      label: { show: !small, position: "outside", color: muted, fontSize: 13, width: 110, overflow: "break" },
      lineStyle: { color: "gradient", opacity: 0.45 },
      emphasis: { focus: "adjacency", lineStyle: { opacity: 0.85 }, label: { color: ink } },
      blur: { itemStyle: { opacity: 0.25 }, lineStyle: { opacity: 0.06 }, label: { opacity: 0.35 } },
      data: items.map((d) => ({ name: d.name, value: d.count, itemStyle: { color: color.get(d.name) } })),
      links: overlap.pairs.map((p) => ({ source: p.a, target: p.b, value: p.count })),
    }],
  });
  window.addEventListener("resize", () => chart.resize());
}

// ECharts needs a sized, visible box, so wait until the slide is near the viewport.
function drawWhenVisible(node, draw) {
  let done = false;
  const go = () => { if (!done && node.isConnected && node.clientWidth && window.echarts) { done = true; draw(); } };
  if (!("IntersectionObserver" in window)) { setTimeout(go, 0); return; }
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { go(); if (done) io.disconnect(); }
  }, { threshold: 0.1 });
  setTimeout(() => node.isConnected && io.observe(node), 0);
}

// ---- Ranked bars: Scopus subject areas, where per-paper overlap isn't known ----

function barsSlide(data, title) {
  const max = Math.max(...data.items.map((d) => d.count));
  const total = data.denominator?.publications;
  const rows = data.items.map((d, i) =>
    el("li", { class: "subject" },
      el("span", { class: "subject-rank" }, String(i + 1)),
      el("span", { class: "subject-name" }, d.name),
      el("span", { class: "subject-bar", "aria-hidden": "true" },
        el("span", { style: `width:${Math.max(4, (d.count / max) * 100)}%` })),
      el("span", { class: "subject-count" },
        `${fmt(d.count)} papers`, total ? el("small", {}, ` ${pct(d.share)}`) : null)));

  return slide(NAME, EYEBROW, title,
    el("ol", { class: "subjects" }, ...rows),
    data.note ? el("p", { class: "section-note" }, data.note) : null);
}
