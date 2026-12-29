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
  // Details open in this panel (beside the diagram on desktop, in place of the intro line, and under
  // it on phones) instead of a floating tooltip, so they never cover the diagram. Same look as the co-authorship ring's card.
  const panel = el("div", { class: "network-card subjects-card", "aria-live": "polite", hidden: "" });
  const ctl = panelControls(panel, chartNode, data);

  const legend = el("ol", { class: "subjects-legend" }, ...items.map((d, i) => {
    const li = el("li", { tabindex: "0", "data-name": d.name },
      el("span", { class: "swatch", style: `background:${color.get(d.name)}`, "aria-hidden": "true" }),
      el("span", { class: "subjects-legend-name" }, d.name),
      el("span", { class: "subjects-legend-count" }, `${fmt(d.count)} papers`, el("small", {}, ` ${pct(d.share)}`)));
    // Touch screens fake a hover before the tap, which would open the panel and move the list.
    if (window.matchMedia("(hover: hover)").matches) {
      li.addEventListener("mouseenter", () => ctl.hoverTheme(i));
      li.addEventListener("mouseleave", () => ctl.leaveTheme(i));
    }
    li.addEventListener("focus", () => ctl.pinTheme(i));
    li.addEventListener("click", () => ctl.pinTheme(i));
    return li;
  }));

  drawWhenVisible(chartNode, () => { drawChord(chartNode, data, color); ctl.attach(); });
  return slide(NAME, EYEBROW, title,
    el("div", { class: "subjects-overlap" },
      el("p", { class: "subjects-cue" }, window.matchMedia("(pointer: coarse)").matches
        ? "Tap a color, ribbon or theme name to see how our themes overlap."
        : "Hover over or click a color, ribbon or theme name to see how our themes overlap."),
      el("p", { class: "subjects-lede" },
        el("strong", { class: "accent" }, pct(overlap.multi / overlap.papers)),
        ` of our papers in these themes cross into another one. The biggest crossover: `,
        el("strong", {}, plural(top.count, "paper", "papers")),
        ` are both ${top.a.toLowerCase()} and ${top.b.toLowerCase()}.`),
      chartNode,
      panel,
      el("div", { class: "subjects-side" },
        legend,
        el("p", { class: "section-note" },
          `Each arc is a theme and each ribbon the papers two themes share; wider means more. ` +
          `${fmt(overlap.multi)} of the ${fmt(overlap.papers)} papers ` +
          `in these five themes are in two or more. ${data.note || ""}`))));
}

// Fills the detail panel. Hovering shows a theme or ribbon; a click or tap pins it (and keeps the
// diagram highlighted) until another click, a tap on empty space, or the × button.
function panelControls(panel, chartNode, data) {
  const { items, overlap } = data;
  const close = el("button", { type: "button", class: "card-close", "aria-label": "Close" }, "×");
  const body = el("div", { class: "card-body" });
  panel.append(close, body);
  const chart = () => window.echarts?.getInstanceByDom(chartNode);
  let pinned = null; // {dataType, dataIndex}

  const themeCard = (d) => {
    const shared = overlap.pairs.filter((p) => p.a === d.name || p.b === d.name)
      .map((p) => [p.a === d.name ? p.b : p.a, p.count]);
    return [
      el("p", { class: "card-title" }, el("strong", {}, d.name), " ",
        el("span", { class: "card-meta" }, `· ${plural(d.count, "paper", "papers")} (${pct(d.share)})`)),
      el("p", { class: "card-label" }, "Papers shared with"),
      el("table", {}, el("tbody", {}, ...shared.map(([other, n]) =>
        el("tr", {}, el("td", {}, other), el("td", { class: "card-count" }, plural(n, "paper", "papers")))))),
      el("p", { class: "card-meta subjects-card-alone" }, `${plural(d.only, "paper", "papers")} in this theme alone`),
    ];
  };
  const ribbonCard = (a, b, n) => [
    el("p", { class: "card-title" }, el("strong", {}, plural(n, "paper", "papers")), " are both"),
    el("p", { class: "subjects-card-pair" }, a, el("span", { class: "card-meta" }, " and "), b),
  ];
  const open = (content) => { body.replaceChildren(...content); panel.hidden = false; };
  // Filled in while hidden: on desktop the panel holds its space, so opening it moves nothing.
  body.replaceChildren(...themeCard(items[0]));
  const show = (p) => {
    if (p.dataType === "edge") open(ribbonCard(p.data.source, p.data.target, p.data.value));
    else open(themeCard(items[p.dataIndex]));
  };
  const unpin = () => {
    if (pinned) chart()?.dispatchAction({ type: "downplay", seriesIndex: 0, ...pinned });
    pinned = null;
  };
  const pin = (p) => {
    unpin();
    pinned = { dataType: p.dataType === "edge" ? "edge" : "node", dataIndex: p.dataIndex };
    chart()?.dispatchAction({ type: "highlight", seriesIndex: 0, ...pinned });
    show(p);
  };
  // On phones the panel is under the diagram, so bring it into view.
  const reveal = () => {
    if (window.matchMedia("(max-width: 800px)").matches) panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  close.addEventListener("click", () => { unpin(); panel.hidden = true; });

  return {
    attach() {
      const c = chart();
      if (!c) return;
      c.on("mouseover", (p) => { if (!pinned) show(p); });
      c.on("click", (p) => {
        pin(p);
        reveal();
      });
      c.getZr().on("click", (e) => { if (!e.target) unpin(); });
    },
    hoverTheme(i) {
      if (pinned) return;
      chart()?.dispatchAction({ type: "highlight", seriesIndex: 0, dataType: "node", dataIndex: i });
      open(themeCard(items[i]));
    },
    leaveTheme(i) {
      if (!pinned) chart()?.dispatchAction({ type: "downplay", seriesIndex: 0, dataType: "node", dataIndex: i });
    },
    pinTheme(i) { pin({ dataType: "node", dataIndex: i }); reveal(); },
  };
}

function drawChord(node, data, color) {
  const css = getComputedStyle(document.documentElement);
  const ink = css.getPropertyValue("--ink").trim();
  const muted = css.getPropertyValue("--ink-muted").trim();
  const bg = css.getPropertyValue("--bg").trim();
  const { items, overlap } = data;
  const small = node.clientWidth < 520;

  const chart = window.echarts.init(node, null, { renderer: "svg" });
  chart.setOption({
    // No floating tooltip: details go to the panel beside or under the diagram.
    tooltip: { show: false },
    series: [{
      type: "chord", startAngle: 90, padAngle: 3, minAngle: 8, cursor: "pointer",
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
