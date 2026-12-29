// Section for data/top_authors.json: Top publishers, Most cited per paper, then "Teamwork makes the dream work"
// (co-authorship ring). Renders three slides that share the "Top authors" eyebrow.
import { comingSoon, el, fmt, googleUrl, pct, slide } from "../util.js";
import { counter, countUp, growBars, whenSeen } from "../motion.js";

export const NAME = "top_authors";

const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

// ---- Top publishers: a mixing desk, one light per paper ----

const MAX_LIGHTS = 70; // past this, a light stands for more than one paper so the desk still fits

function mixer(entries) {
  const each = Math.ceil(Math.max(...entries.map((d) => d.papers)) / MAX_LIGHTS);
  const top = Math.ceil(entries[0].papers / each);
  const desk = el("ol", { class: "mixer", style: `--top:${top}` }, ...entries.map((d) => {
    const count = el("span", { class: "mixer-count", "aria-live": "off" }, fmt(d.papers));
    // Last place lights up first, so the top spot is the finale.
    const wait = (entries.length - d.rank) * 550;
    const li = el("li", { style: `--n:${Math.ceil(d.papers / each)};--wait:${wait}ms` },
      el("div", { class: "mixer-meter", "aria-hidden": "true" }, el("i"), el("b")),
      el("div", { class: "mixer-text" },
        el("span", { class: "chart-rank" }, `#${d.rank}`),
        el("strong", { class: "chart-name" }, d.members.join(" & ")),
        el("span", { class: "mixer-papers" }, count, d.papers === 1 ? " paper" : " papers"),
        el("span", { class: "chart-meta" }, d.citations ? plural(d.citations, "citation", "citations") : "")));
    li.start = () => countUp((x) => { count.textContent = fmt(Math.round(x)); }, d.papers, 900, wait);
    return li;
  }));
  reveal(desk);
  return { chart: desk, key: each === 1 ? "Each light is one paper." : `Each light is ${each} papers.` };
}

// ---- Most cited per paper: records, larger with more citations per paper, one groove per paper ----

function records(entries) {
  const best = entries[0].per_paper;
  const shelf = el("ol", { class: "records" }, ...entries.map((d) => {
    const grooves = Math.min(d.papers, 60);
    const disc = el("div", { class: "record", "aria-hidden": "true", style: `--size:${Math.sqrt(d.per_paper / best)}` });
    disc.innerHTML = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="49.5" fill="#211e19"/>
      <path d="M50 50L22 9A49.5 49.5 0 0 1 42 1.2zM50 50L78 91A49.5 49.5 0 0 1 58 98.8z" fill="#4b4437"/>
      <g fill="none" stroke="#8d7a53" stroke-width=".45">${Array.from({ length: grooves }, (_, k) =>
        `<circle cx="50" cy="50" r="${(22 + ((k + 0.5) * 26) / grooves).toFixed(2)}"/>`).join("")}</g>
      <circle cx="50" cy="50" r="19.5" fill="#cfaf72"/></svg>`;
    disc.append(el("span", {}, d.per_paper.toFixed(1)));
    return el("li", { style: `--wait:${(entries.length - d.rank) * 350}ms` },
      el("div", { class: "record-slot" }, disc),
      el("div", { class: "record-text" },
        el("span", { class: "chart-rank" }, `#${d.rank}`),
        el("strong", { class: "chart-name" }, d.members.join(" & ")),
        el("span", { class: "record-rate" }, `${d.per_paper.toFixed(1)} per paper`),
        el("span", { class: "chart-meta" }, `${plural(d.citations, "citation", "citations")} on ${plural(d.papers, "paper", "papers")}`)));
  }));
  reveal(shelf);
  return { chart: shelf, key: "A bigger record means more citations per paper, and each groove is one paper." };
}

// Hidden until the slide is in view, then played once.
function reveal(chart) {
  chart.classList.add("waiting");
  whenSeen(chart, (instant) => {
    chart.classList.remove("waiting");
    if (instant) return;
    chart.classList.add("playing");
    for (const li of chart.children) li.start?.();
  });
}

function list(id, eyebrow, block, lede, draw) {
  if (!block.entries.length) {
    return slide(id, eyebrow, block.title,
      el("p", { class: "lede" }, "No research paper this year qualified for this list."));
  }
  const tied = block.tied_beyond_cutoff
    ? ` ${plural(block.tied_beyond_cutoff, "more ties", "more tie")} the last place and ${block.tied_beyond_cutoff === 1 ? "is" : "are"} left out by name order.`
    : "";
  const { chart, key } = draw(block.entries);
  return slide(id, eyebrow, block.title,
    el("p", { class: "lede chart-lede" }, `${lede} ${key}`),
    chart,
    el("p", { class: "duos-note" }, block.note + tied));
}

export function render(data) {
  const title = data?.title || "Top authors";
  if (data?.status === "unavailable") {
    return slide(NAME, "Top authors", title, el("p", { class: "lede" }, data.reason));
  }
  if (data?.status !== "ready") return slide(NAME, "Top authors", title, comingSoon(title));
  const { publishers, cited } = data;
  return [
    list(NAME, "Top authors · Most papers", publishers,
      `The VALIANT members on the most research papers this year, out of ${plural(publishers.publications,
        "research paper", "research papers")} with a VALIANT author.`, mixer),
    list("top_cited_authors", "Top authors · Citations per publication", cited,
      `The VALIANT members whose research papers from this year average the most citations so far, among those with ${
        cited.min_papers} or more.`, records),
    teamwork(data),
    network(data),
  ];
}

// ---- Teamwork: how often more than one VALIANT researcher was on a paper ----

function teamwork(data) {
  const t = data.teamwork;
  const id = "teamwork";
  const eyebrow = "Teamwork";
  if (!t || !t.multi_member) {
    return slide(id, eyebrow, "Better together",
      el("p", { class: "lede" }, "No research paper this year had two or more VALIANT researchers on it."));
  }
  const oneIn = Math.round(1 / t.share);
  const team = t.by_members.filter((b) => b.members !== "1");
  const chartNode = el("div", { class: "chart teamwork-chart", role: "img",
    "aria-label": "Team papers by number of VALIANT researchers: " +
      team.map((b) => `${b.members} researchers, ${b.papers} papers`).join("; ") });
  drawWhenVisible(chartNode, () => drawTeamChart(chartNode, team));
  const r = t.record;
  const tile = (value, label, extra) => el("div", { class: "tile" },
    counter("div", { class: "value" }, value, fmt, { delay: 500 }), el("div", { class: "label" }, label), extra || null);
  return slide(id, eyebrow, "Better together",
    el("div", { class: "teamwork" },
      el("div", { class: "teamwork-hero" },
        counter("div", { class: "hero-number" }, t.multi_member, fmt, { ms: 1800 }),
        el("p", { class: "hero-caption" },
          `research papers had two or more VALIANT researchers on them. That's ${pct(t.share)} of our ` +
          `research papers${oneIn >= 2 ? `, about 1 in ${oneIn}` : ""}.`)),
      el("div", { class: "tiles teamwork-tiles" },
        tile(r.members, "VALIANT researchers on a single paper, our biggest team",
          el("p", { class: "teamwork-record" }, el("em", {}, r.title), " ",
            el("a", { class: "button small", href: googleUrl(r.title), target: "_blank", rel: "noopener",
              "aria-label": `Search Google for ${r.title}` }, "Google it"))),
        tile(t.distinct_pairs, "different pairs of VALIANT researchers wrote a paper together"),
        tile(t.median_members, "VALIANT researchers on a typical team paper")),
      el("div", { class: "teamwork-dist" },
        el("h3", {}, "Team papers by number of VALIANT researchers"),
        chartNode),
      el("p", { class: "duos-note" }, `Out of ${plural(t.publications, "research paper", "research papers")} ` +
        `with a VALIANT author. Researchers are matched to the roster by Scopus author ID.`)));
}

function drawTeamChart(node, team) {
  const css = getComputedStyle(document.documentElement);
  const ink = css.getPropertyValue("--ink-muted").trim();
  const accent = css.getPropertyValue("--accent").trim();
  const surface = css.getPropertyValue("--surface").trim();
  const chart = window.echarts.init(node, null, { renderer: "svg" });
  growBars(node, chart, {
    grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
    tooltip: { trigger: "item", confine: true, backgroundColor: surface, borderColor: "#333",
      textStyle: { color: css.getPropertyValue("--ink").trim() },
      formatter: (p) => `${plural(p.value, "paper", "papers")} with ${p.name} VALIANT researchers` },
    xAxis: { type: "category", data: team.map((b) => b.members), axisLine: { lineStyle: { color: "#333" } },
      axisTick: { show: false }, axisLabel: { color: ink, fontSize: 14 } },
    yAxis: { type: "value", show: false },
    series: [{ type: "bar", barMaxWidth: 56,
      itemStyle: { color: accent, borderRadius: [4, 4, 0, 0] },
      label: { show: true, position: "top", color: ink, fontSize: 14 } }],
  }, "yAxis", team.map((b) => b.papers));
  window.addEventListener("resize", () => chart.resize());
}

// ---- Teamwork makes the dream work: co-authorship ring ----

function network(data) {
  const { network: net, duos } = data;
  const id = "who_works_with_whom";
  const eyebrow = "Better together";
  if (!net || !net.edges.length) {
    return slide(id, eyebrow, "Teamwork makes the dream work",
      el("p", { class: "lede" }, "No research paper this year had two or more VALIANT members on it."));
  }
  const chartNode = el("div", { class: "chart network-chart", role: "img",
    "aria-label": `Co-authorship network of ${net.nodes.length} VALIANT members joined by ${net.edges.length} ` +
      `collaborations. Hover over or tap a name to list who they work with most.` });
  // Member cards open in this panel (beside the ring on desktop, under it on phones) instead of
  // a floating tooltip, so they never cover the ring.
  const panel = el("div", { class: "network-card", "aria-live": "polite", hidden: "" });
  drawWhenVisible(chartNode, () => drawNetwork(chartNode, net, duos, panel));
  return slide(id, eyebrow, "Teamwork makes the dream work",
    el("div", { class: "network" },
      el("p", { class: "network-lede" },
        `Every line comes from our ${plural(duos.publications, "research paper", "research papers")} with at ` +
        `least two VALIANT members, joining two people who wrote one together. Thicker lines mean more papers. `,
        el("strong", {}, "Who did you work with this year? Find your name.")),
      search(chartNode, net),
      chartNode,
      el("div", { class: "network-side" },
        panel,
        el("p", { class: "duos-note" },
          `Hover over or tap a name to see who they work with most. Pinch or scroll to zoom.`))));
}

// Name search: pick or type a name to highlight that member on the ring and open their card.
function search(chartNode, net) {
  const listId = "network-names";
  const names = net.nodes.map((n) => n.name).sort((a, b) => a.localeCompare(b));
  const input = el("input", { type: "search", id: "network-search", list: listId, autocomplete: "off",
    placeholder: "Type a name", "aria-describedby": "network-search-status" });
  const status = el("p", { class: "network-search-status", id: "network-search-status", "aria-live": "polite" });
  const options = el("datalist", { id: listId }, ...names.map((n) => el("option", { value: n })));

  const find = (q) => {
    const t = q.trim().toLowerCase();
    if (!t) return null;
    const exact = names.find((n) => n.toLowerCase() === t);
    if (exact) return exact;
    const hits = names.filter((n) => n.toLowerCase().split(" ").some((w) => w.startsWith(t)) || n.toLowerCase().startsWith(t));
    return hits.length === 1 ? hits[0] : null;
  };
  const show = (final) => {
    if (!chartNode.showMember) return;
    const name = find(input.value);
    status.textContent = "";
    if (!name) {
      if (final && input.value.trim()) {
        status.textContent = "Not on the ring. Only members who wrote a research paper with another VALIANT " +
          "member this year are shown.";
      }
      return;
    }
    chartNode.showMember(name);
  };
  input.addEventListener("input", () => show(false));
  input.addEventListener("change", () => show(true));
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") show(true); });

  return el("div", { class: "network-search" },
    el("label", { for: "network-search" }, "Find a member"), input, options, status);
}

// ECharts needs a sized, visible box; slides off screen have one, but wait until the slide is
// near the viewport so the force layout settles in front of the reader.
function drawWhenVisible(node, draw) {
  let done = false;
  const go = () => { if (!done && node.isConnected && node.clientWidth && window.echarts) { done = true; draw(); } };
  if (!("IntersectionObserver" in window)) { setTimeout(go, 0); return; }
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { go(); if (done) io.disconnect(); }
  }, { threshold: 0.1 });
  setTimeout(() => node.isConnected && io.observe(node), 0);
}

function drawNetwork(node, net, duos, panel) {
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue("--accent").trim();
  const ink = css.getPropertyValue("--ink").trim();
  const muted = css.getPropertyValue("--ink-muted").trim();
  const surface = css.getPropertyValue("--surface").trim();
  const bg = css.getPropertyValue("--bg").trim();

  const maxPapers = Math.max(...net.nodes.map((n) => n.papers));
  const maxShared = Math.max(...net.edges.map((e) => e[2]));
  const small = node.clientWidth < 600;
  const topPairs = new Set(duos.entries.map((d) => d.members.join("|")));

  // Ring order: start with the most connected member, then keep adding whoever shares the most
  // papers with the members already placed. Close collaborators end up side by side, so most
  // lines stay short and the busy groups read as arcs of the ring.
  const weight = net.nodes.map(() => new Map());
  for (const [a, b, w] of net.edges) { weight[a].set(b, w); weight[b].set(a, w); }
  const order = [0];
  const placed = new Set(order);
  const pull = new Map();
  while (order.length < net.nodes.length) {
    const last = order[order.length - 1];
    for (const [j, w] of weight[last]) if (!placed.has(j)) pull.set(j, (pull.get(j) || 0) + w);
    let best = -1;
    let bestPull = -1;
    for (let j = 0; j < net.nodes.length; j++) {
      if (placed.has(j)) continue;
      const p = pull.get(j) || 0;
      if (p > bestPull) { best = j; bestPull = p; }
    }
    order.push(best);
    placed.add(best);
  }
  const position = new Map(order.map((i, k) => [i, k]));

  // Each member's most frequent VALIANT co-authors, for their card.
  const partners = (i) => [...weight[i]]
    .sort((x, y) => y[1] - x[1] || net.nodes[x[0]].name.localeCompare(net.nodes[y[0]].name))
    .slice(0, 5);
  const memberCard = (i) => {
    const n = net.nodes[i];
    return [
      el("p", { class: "card-title" }, el("strong", {}, n.name), " ",
        el("span", { class: "card-meta" }, `· ${plural(n.papers, "research paper", "research papers")}`)),
      el("p", { class: "card-label" }, "Works most with"),
      el("table", {}, ...partners(i).map(([j, w]) => el("tr", {},
        el("td", {}, net.nodes[j].name), el("td", { class: "card-count" }, plural(w, "paper", "papers"))))),
      n.collaborators > 5 ? el("p", { class: "card-meta" }, `and ${fmt(n.collaborators - 5)} more`) : null,
    ];
  };
  const pairCard = (a, b, w) => [
    el("p", { class: "card-title" }, el("strong", {}, `${net.nodes[a].name} & ${net.nodes[b].name}`)),
    el("p", { class: "card-meta" }, `${plural(w, "research paper", "research papers")} together`),
  ];

  const nodes = order.map((i) => {
    const n = net.nodes[i];
    return {
      name: n.name, value: n.papers, member: i,
      symbolSize: 5 + 17 * Math.sqrt(n.papers / maxPapers) * (small ? 0.75 : 1),
    };
  });
  const links = net.edges.map(([a, b, w]) => {
    const pair = [net.nodes[a].name, net.nodes[b].name].sort().join("|");
    const top = topPairs.has(pair);
    return {
      source: position.get(a), target: position.get(b), value: w, pair: [a, b],
      lineStyle: { width: 0.6 + 5 * (w / maxShared), color: top ? accent : muted,
        opacity: top ? 0.9 : 0.12 + 0.55 * (w / maxShared) },
    };
  });

  // Dragging to pan the ring would swallow the swipe that moves to the next slide on touch
  // screens, so pan and zoom only with a mouse or trackpad. Tapping a name still works.
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const chart = window.echarts.init(node, null, { renderer: "canvas" });
  chart.setOption({
    tooltip: { show: false },
    series: [{
      type: "graph", layout: "circular", circular: { rotateLabel: true }, roam: !touch,
      left: small ? 88 : 130, right: small ? 88 : 130, top: small ? 80 : 115, bottom: small ? 80 : 115,
      data: nodes, links,
      itemStyle: { color: accent, borderColor: bg, borderWidth: 1 },
      label: { show: true, position: "right", color: muted, fontSize: small ? 8 : 11 },
      lineStyle: { curveness: 0.3 },
      emphasis: { focus: "adjacency", lineStyle: { color: accent, opacity: 1 }, label: { color: ink, fontWeight: 600 } },
      blur: { itemStyle: { opacity: 0.15 }, lineStyle: { opacity: 0.04 }, label: { opacity: 0.25 } },
    }],
  });
  window.addEventListener("resize", () => chart.resize());

  // The card panel: hover (or tap) a name or line to fill it; × empties it and clears the highlight.
  let pinned = -1;
  const close = el("button", { type: "button", class: "card-close", "aria-label": "Close" }, "×");
  const body = el("div", { class: "card-body" });
  panel.append(close, body);
  const open = (content) => { body.replaceChildren(...content.filter(Boolean)); panel.hidden = false; };
  const unpin = () => {
    if (pinned >= 0) chart.dispatchAction({ type: "downplay", seriesIndex: 0, dataIndex: pinned });
    pinned = -1;
  };
  const pin = (idx) => {
    unpin();
    pinned = idx;
    chart.dispatchAction({ type: "highlight", seriesIndex: 0, dataIndex: idx });
  };
  close.addEventListener("click", () => { unpin(); panel.hidden = true; body.replaceChildren(); });
  const showData = (p) => {
    if (p.dataType === "node") open(memberCard(p.data.member));
    else if (p.dataType === "edge") open(pairCard(...p.data.pair, p.data.value));
  };
  chart.on("mouseover", (p) => { if (pinned < 0) showData(p); });
  chart.on("click", (p) => {
    showData(p);
    if (p.dataType === "node") pin(p.dataIndex);
    if (small) panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
  // A tap or click on empty space unpins, so hovering shows other members again.
  chart.getZr().on("click", (e) => { if (!e.target) unpin(); });
  node.showMember = (name) => {
    const idx = nodes.findIndex((n) => n.name === name);
    if (idx < 0) return;
    open(memberCard(nodes[idx].member));
    pin(idx);
  };
}
