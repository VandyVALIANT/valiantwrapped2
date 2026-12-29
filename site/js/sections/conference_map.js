// "On tour": where this year's conference papers were presented, on a map that plays in date order,
// with the top conference venues beside it. From the conferences block of data/top_journals.json;
// the outline of the world is in world.js, loaded when the slide comes near.
import { el, fmt, pct, slide } from "../util.js";

const HOME = { city: "Nashville", lat: 36.16, lon: -86.78 };
const VIEWS = [ // name, west, south, east, north
  ["World", -128, -40, 150, 68],
  ["North America", -128, 15, -64, 53],
  ["Europe and Africa", -14, 28, 35, 63],
  ["Asia", 98, -2, 136, 44],
];
const SVG = "http://www.w3.org/2000/svg";
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const svg = (tag, attrs = {}) => {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};
const month = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
const where = (c) => (c.region ? `${c.city}, ${c.region}` : c.city);

function venues(block) {
  const max = Math.max(...block.items.map((v) => v.papers), 1);
  return el("div", { class: "tour-venues" }, el("h3", {}, "Top conference venues"),
    el("ol", {}, ...block.items.map((v) => el("li", {},
      el("span", { class: "tour-venue-name" }, v.name),
      el("span", { class: "tour-venue-count" }, plural(v.papers, "paper", "papers"), el("small", {}, ` ${pct(v.share)}`)),
      el("span", { class: "venue-bar", "aria-hidden": "true" }, el("span", { style: `width:${(v.papers / max) * 100}%` }))))),
    block.tied_beyond ? el("p", { class: "venue-note" }, `${plural(block.tied_beyond, "other venue ties", "other venues tie")} with the last one.`) : null);
}

export function render(block) {
  if (!block?.items?.length) return null;
  const map = block.map;
  if (!map?.items.length) return slide("conferences", "Top conference venues", "On tour", venues(block));

  const box = el("div", { class: "tour-map" });
  const caption = el("p", { class: "tour-caption" });
  const card = el("div", { class: "network-card tour-card", "aria-live": "polite", hidden: "" });
  const controls = el("div", { class: "tour-controls" });
  const early = map.items.some((c) => c.first && Number(c.first.slice(0, 4)) < Number(map.items[0].first?.slice(0, 4)));
  const s = slide("conferences", "Top conference venues", "On tour",
    el("p", { class: "lede tour-lede" },
      `Our ${plural(map.papers, "conference paper", "conference papers")} went to meetings in ${plural(map.cities, "city", "cities")}`
        + `${map.continents > 1 ? ` on ${map.continents} continents` : ""}.`),
    el("div", { class: "tour" },
      el("div", { class: "tour-stage" }, box, caption, controls),
      el("div", { class: "tour-side" }, card, venues(block))),
    el("p", { class: "venue-note" },
      "Bigger circles mean more papers. Cities are where Scopus says each conference was held. "
        + (early ? "Some met the year before their papers were published. " : "")
        + (map.unmapped ? `${plural(map.unmapped, "paper has", "papers have")} no city we could place.` : "")));

  let started = false;
  const start = () => {
    if (started || !box.clientWidth) return;
    started = true;
    import("../world.js").then((world) => drawMap(world, map, { box, caption, card, controls }));
  };
  new IntersectionObserver((entries, io) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); start(); }
  }, { threshold: 0.3 }).observe(box);
  return s;
}

function drawMap({ LAND, BORDERS, project }, map, { box, caption, card, controls }) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cities = map.items.map((c) => { const [x, y] = project(c.lon, c.lat); return { ...c, x, y }; });
  const tour = [...cities].sort((a, b) => (a.first || "9").localeCompare(b.first || "9") || b.papers - a.papers);
  const [hx, hy] = project(HOME.lon, HOME.lat);

  const root = svg("svg", { role: "group", "aria-label": "Map of conference cities" });
  const lines = svg("g", { class: "tour-lines", "aria-hidden": "true" });
  const dots = svg("g");
  const labels = svg("g", { class: "tour-labels", "aria-hidden": "true" });
  const home = svg("circle", { class: "tour-home", cx: hx, cy: hy });
  root.append(svg("path", { d: LAND, class: "tour-land" }), svg("path", { d: BORDERS, class: "tour-borders" }), lines, home, dots, labels);
  box.append(root);

  // Small circles go on top of large ones, so every city can be reached.
  for (const c of cities) {
    const lift = Math.min(70, Math.hypot(c.x - hx, c.y - hy) * 0.22);
    c.line = svg("path", { d: `M${hx} ${hy}Q${(hx + c.x) / 2} ${(hy + c.y) / 2 - lift} ${c.x} ${c.y}` });
    lines.append(c.line);
    c.node = svg("g", { class: "tour-city", tabindex: "0", role: "button", transform: `translate(${c.x} ${c.y})`,
      "aria-label": `${where(c)}: ${plural(c.papers, "conference paper", "conference papers")}` });
    c.hit = svg("circle", { class: "tour-hit" });
    c.dot = svg("circle", { class: "tour-dot" });
    c.node.append(c.hit, c.dot);
    dots.append(c.node);
    c.node.addEventListener("click", () => pick(c));
    c.node.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(c); } });
  }

  let picked = null;
  function pick(c) {
    finish();
    picked = c;
    const shown = c.conferences.slice(0, 4);
    const close = el("button", { type: "button", class: "card-close", "aria-label": "Close" }, "×");
    close.addEventListener("click", () => { picked = null; card.hidden = true; mark(); });
    card.replaceChildren(close,
      el("p", { class: "card-title" }, el("strong", {}, where(c))),
      el("p", { class: "card-meta" }, plural(c.papers, "paper", "papers"), c.first ? ` · ${c.conferences.length > 1 ? "first in " : ""}${month(c.first)}` : ""),
      el("ul", {}, ...shown.map((x) => el("li", {}, x.name, x.papers > 1 ? el("span", { class: "card-meta" }, ` (${x.papers} papers)`) : null))),
      c.conferences.length > shown.length ? el("p", { class: "card-meta" }, `and ${c.conferences.length - shown.length} more`) : "");
    card.hidden = false;
    mark();
    if (window.innerWidth <= 800) card.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }
  const mark = () => cities.forEach((c) => {
    c.node.classList.toggle("picked", c === picked);
    c.line.classList.toggle("picked", c === picked);
  });

  // ---- zoom: the four views are windows onto the same drawing ----
  let view = VIEWS[0];
  let win = null; // [x, y, width, height] in map units
  const fit = ([, west, south, east, north]) => {
    const xs = [];
    const ys = [];
    for (const lat of [south, (south + north) / 2, north]) {
      for (const lon of [west, east]) { const [x, y] = project(lon, lat); xs.push(x); ys.push(y); }
    }
    let [x, y] = [Math.min(...xs), Math.min(...ys)];
    let w = Math.max(...xs) - x;
    let h = Math.max(...ys) - y;
    const ratio = box.clientWidth / box.clientHeight;
    if (w / h < ratio) { x -= (h * ratio - w) / 2; w = h * ratio; } else { y -= (w / ratio - h) / 2; h = w / ratio; }
    return [x, y, w, h];
  };
  function paint(to) {
    win = to;
    root.setAttribute("viewBox", to.map((v) => v.toFixed(2)).join(" "));
    const k = to[2] / box.clientWidth; // map units per screen pixel, so circles keep their size
    const grow = view === VIEWS[0] ? 1 : 1.35;
    const small = box.clientWidth < 500 ? 0.75 : 1;
    for (const c of cities) {
      c.r = (3 + 2.7 * Math.sqrt(c.papers)) * grow * small;
      c.dot.setAttribute("r", c.r * k);
      c.hit.setAttribute("r", Math.max(c.r, view === VIEWS[0] ? 9 : 18) * k);
    }
    home.setAttribute("r", 4 * k);
    root.style.setProperty("--px", k);
  }
  // Names go beside their circles wherever they don't run into each other; bigger cities first.
  function name() {
    labels.replaceChildren();
    const [x0, y0, w] = win;
    const k = w / box.clientWidth;
    const size = 12;
    const taken = [];
    const hits = (a) => taken.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
    const at = (x, y) => [(x - x0) / k, (y - y0) / k];
    const visible = cities.filter((c) => c.node.classList.contains("on"));
    for (const c of visible) { const [x, y] = at(c.x, c.y); taken.push([x - c.r, y - c.r, x + c.r, y + c.r]); }
    const wanted = [...visible.filter((c) => view !== VIEWS[0] || c.papers >= 3).map((c) => [c.city, c.x, c.y, c.r, ""]),
      [HOME.city, hx, hy, 4, "home"]];
    for (const [text, mx, my, r, cls] of wanted) {
      const [x, y] = at(mx, my);
      const tw = text.length * size * 0.56;
      const spots = [["start", x + r + 4, y], ["end", x - r - 4, y], ["middle", x, y - r - 9], ["middle", x, y + r + 9],
        ["end", x - r - 2, y + 13], ["start", x + r + 2, y + 13], ["end", x - r - 2, y - 13], ["start", x + r + 2, y - 13]];
      for (const [anchor, tx, ty] of spots) {
        const left = anchor === "start" ? tx : anchor === "end" ? tx - tw : tx - tw / 2;
        const b = [left, ty - 7, left + tw, ty + 7];
        if (b[0] < 0 || b[2] > box.clientWidth || b[1] < 0 || b[3] > box.clientHeight || hits(b)) continue;
        taken.push(b);
        const t = svg("text", { x: x0 + tx * k, y: y0 + ty * k, "text-anchor": anchor, "dominant-baseline": "central", "font-size": size * k, class: cls });
        t.textContent = text;
        labels.append(t);
        break;
      }
    }
  }
  let move = 0;
  function look(v) {
    view = v;
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(views[i] === v)));
    cancelAnimationFrame(move);
    const from = win;
    const to = fit(v);
    if (still || !from) { paint(to); name(); return; }
    labels.replaceChildren();
    const began = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - began) / 700);
      const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
      paint(from.map((a, i) => a + (to[i] - a) * e));
      if (p < 1) move = requestAnimationFrame(step); else name();
    };
    move = requestAnimationFrame(step);
  }

  // ---- the tour: cities light up in the order the conferences met ----
  let timer = 0;
  const rest = "Pick a region, or tap a city to see what was on.";
  function finish() {
    clearTimeout(timer);
    cities.forEach((c) => { c.node.classList.add("on"); c.line.classList.add("on"); });
    caption.textContent = rest;
    if (win) name();
  }
  function play() {
    clearTimeout(timer);
    picked = null;
    card.hidden = true;
    mark();
    if (still) { finish(); return; }
    cities.forEach((c) => { c.node.classList.remove("on"); c.line.classList.remove("on"); });
    if (view !== VIEWS[0]) look(VIEWS[0]); else name();
    let i = 0;
    const next = () => {
      const c = tour[i];
      if (!c) { finish(); return; }
      c.node.classList.add("on");
      c.line.classList.add("on");
      caption.replaceChildren(el("strong", {}, c.city), c.first ? ` · ${month(c.first)}` : "", ` · ${plural(c.papers, "paper", "papers")}`);
      name();
      i += 1;
      timer = setTimeout(next, 420);
    };
    timer = setTimeout(next, 700);
  }

  const inside = ([, west, south, east, north]) => cities.some((c) => c.lon > west && c.lon < east && c.lat > south && c.lat < north);
  const views = VIEWS.filter(inside);
  const buttons = views.map((v) => {
    const b = el("button", { type: "button", class: "story-choice", "aria-pressed": "false" }, v[0]);
    b.addEventListener("click", () => { picked = null; card.hidden = true; mark(); finish(); look(v); });
    return b;
  });
  const replay = el("button", { type: "button", class: "story-choice tour-replay" }, "▶ Replay the tour");
  replay.addEventListener("click", play);
  controls.append(...buttons, replay);

  look(VIEWS[0]);
  play();
  new ResizeObserver(() => { if (box.clientWidth) { cancelAnimationFrame(move); paint(fit(view)); name(); } }).observe(box);
}
