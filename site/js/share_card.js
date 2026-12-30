// Shareable "Wrapped" summary cards: three 1080x1920 portrait PNGs (Stories size) about the
// community as a whole, drawn on a canvas in the visitor's browser from the same JSON the slides
// use. The visitor picks one; the card itself is not sent anywhere. The PNG is downloaded, or handed to the
// device's share sheet where the Web Share API accepts files. No individual names on any card.
import { el, fmt } from "./util.js";
import { countEvent } from "./stats.js";

const W = 1080;
const H = 1920;
const PAD = 80;
const GOLD = "#cfaf72";
const INK = "#f5f2ea";
const MUTED = "#b5ada0";
const BG = "#0d0d0d";
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SITE_URL = "vandyvaliant.github.io/valiantwrapped2";
const THEME_COLORS = ["#d28e05", "#338ced", "#e76624", "#9887ef", "#00a888"]; // same as top_subjects.js

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// First image that loads, or null.
async function firstImage(...srcs) {
  for (const src of srcs) {
    const img = await loadImage(src);
    if (img) return img;
  }
  return null;
}

const font = (weight, size) => `${weight} ${size}px ${FONT}`;

// Shrink text to fit maxWidth (down to minSize), then cut it with an ellipsis if it still does not fit.
function fitText(ctx, text, maxWidth, weight, size, minSize = size * 0.75) {
  let s = size;
  ctx.font = font(weight, s);
  while (ctx.measureText(text).width > maxWidth && s > minSize) {
    s -= 1;
    ctx.font = font(weight, s);
  }
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

function label(ctx, text, x, y) {
  ctx.fillStyle = MUTED;
  ctx.font = font(700, 28);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
  ctx.fillText(text.toUpperCase(), x, y);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}

// Pulls what the cards show out of the JSON. Anything missing is just left off.
export function cardContent(summary, sections) {
  const ready = (name) => (sections[name]?.status === "ready" ? sections[name] : null);
  const band = ready("music_personality");
  const authors = ready("top_authors");
  return {
    year: summary.year,
    papers: summary.publications,
    teamSize: summary.authors_per_paper?.median,
    openShare: summary.open_access?.share,
    band: band && { artist: band.artist, tagline: band.tagline, genreId: band.genre_id },
    network: authors?.network?.nodes?.length ? authors.network : null,
    pairs: authors?.teamwork?.distinct_pairs,
    themes: ready("top_subjects")?.items || [],
    researchPapers: summary.research_publications,
  };
}

// Draw an image to cover the box (like CSS object-fit: cover).
function cover(ctx, img, x, y, w, h) {
  const iw = img.naturalWidth || w, ih = img.naturalHeight || h; // an SVG may report no size
  const s = Math.max(w / iw, h / ih);
  const sw = w / s, sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

function centre(ctx, text, y, weight, size, colour, minSize = size) {
  ctx.textAlign = "center";
  ctx.fillStyle = colour;
  ctx.fillText(fitText(ctx, text, W - 2 * PAD, weight, size, minSize), W / 2, y);
  ctx.textAlign = "left";
}

function centredLabel(ctx, text, y) {
  ctx.textAlign = "center";
  label(ctx, text, W / 2, y);
  ctx.textAlign = "left";
}

// Logo + "VALIANT Wrapped 2026", centred.
function header(ctx, logo, year) {
  ctx.font = font(800, 50);
  const words = [["VALIANT ", INK], ["Wrapped ", GOLD], [String(year), INK]];
  const textW = words.reduce((w, [t]) => w + ctx.measureText(t).width, 0);
  const logoW = logo ? 92 : 0;
  let x = (W - textW - logoW) / 2;
  if (logo) { ctx.drawImage(logo, x, 64, 76, 73); x += logoW; }
  for (const [t, colour] of words) {
    ctx.fillStyle = colour;
    ctx.fillText(t, x, 118);
    x += ctx.measureText(t).width;
  }
}

// Where to see the rest: the same on every card.
function footer(ctx) {
  centre(ctx, "For VALIANT’s full year in review, visit:", 1800, 500, 30, MUTED);
  centre(ctx, SITE_URL, 1852, 700, 34, GOLD);
}

function goldGlow(ctx, x, y, r, alpha) {
  const g = ctx.createRadialGradient(x, y, 40, x, y, r);
  g.addColorStop(0, `rgba(207,175,114,${alpha})`);
  g.addColorStop(1, "rgba(207,175,114,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// Band photo: the community as one band. The photo full width, the band's name and tagline,
// three numbers about all of us.
async function drawBand(ctx, c, logo) {
  const id = c.band?.genreId;
  const photo = id ? await firstImage(`img/bands/${id}-artist.jpg`, `img/bands/${id}-album.jpg`, `img/bands/${id}.svg`) : null;

  // Photo from under the header down to where the band name sits, fading into the black.
  const top = 150;
  if (photo) {
    cover(ctx, photo, 0, top, W, W);
    const fadeIn = ctx.createLinearGradient(0, top, 0, top + 150);
    fadeIn.addColorStop(0, "rgba(13,13,13,1)");
    fadeIn.addColorStop(1, "rgba(13,13,13,0)");
    ctx.fillStyle = fadeIn;
    ctx.fillRect(0, top, W, 150);
    const fadeOut = ctx.createLinearGradient(0, top + W - 370, 0, top + W);
    fadeOut.addColorStop(0, "rgba(13,13,13,0)");
    fadeOut.addColorStop(1, "rgba(13,13,13,1)");
    ctx.fillStyle = fadeOut;
    ctx.fillRect(0, top + W - 370, W, 370);
  } else {
    goldGlow(ctx, W / 2, 640, 760, 0.38);
  }
  header(ctx, logo, c.year);

  if (c.band) {
    centredLabel(ctx, "Our fictional music persona", 1120);
    centre(ctx, c.band.artist, 1236, 900, 110, GOLD, 64);
    if (c.band.tagline) centre(ctx, c.band.tagline, 1306, 500, 34, INK, 26);
  }

  // Three numbers about all of us.
  const stats = [
    [fmt(c.papers), ["papers"]],
    c.teamSize != null ? [fmt(c.teamSize), ["authors on a", "typical paper"]] : null,
    c.openShare != null ? [`${Math.round(c.openShare * 100)}%`, ["free to", "read"]] : null,
  ].filter(Boolean);
  const tileW = (W - 2 * PAD) / stats.length;
  ctx.textAlign = "center";
  stats.forEach(([value, lines], i) => {
    const cx = PAD + tileW * (i + 0.5);
    ctx.fillStyle = GOLD;
    ctx.fillText(fitText(ctx, value, tileW - 20, 900, 96, 64), cx, 1490);
    ctx.fillStyle = MUTED;
    ctx.font = font(600, 28);
    lines.forEach((line, k) => ctx.fillText(line, cx, 1542 + k * 36));
  });
  ctx.textAlign = "left";
  centre(ctx, "Played together, by all of us.", 1690, 700, 44, INK);
}

// Constellation: the co-authorship ring from the "Teamwork" slide, without names. Each dot is
// someone who wrote with another member; each thread a pair who wrote together.
function drawRing(ctx, c, logo) {
  goldGlow(ctx, W / 2, 780, 700, 0.3);
  header(ctx, logo, c.year);
  centredLabel(ctx, "One center, many voices", 250);
  const { nodes, edges } = c.network;
  const cx = W / 2, cy = 790, R = 400;
  const pos = nodes.map((_, i) => {
    const a = -Math.PI / 2 + (i / nodes.length) * Math.PI * 2;
    return [cx + R * Math.cos(a), cy + R * Math.sin(a)];
  });
  const maxShared = Math.max(1, ...edges.map((e) => e[2]));
  ctx.lineCap = "round";
  // Thin threads first so the strongest partnerships sit on top.
  for (const [a, b, shared] of [...edges].sort((p, q) => p[2] - q[2])) {
    if (!pos[a] || !pos[b]) continue;
    const k = shared / maxShared;
    ctx.beginPath();
    ctx.moveTo(...pos[a]);
    ctx.quadraticCurveTo(cx, cy, ...pos[b]);
    ctx.strokeStyle = `rgba(207,175,114,${0.12 + 0.6 * k})`;
    ctx.lineWidth = 1.2 + 5 * k;
    ctx.stroke();
  }
  const maxPapers = Math.max(1, ...nodes.map((n) => n.papers));
  nodes.forEach((n, i) => {
    ctx.beginPath();
    ctx.arc(pos[i][0], pos[i][1], 6 + 12 * Math.sqrt(n.papers / maxPapers), 0, Math.PI * 2);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = BG;
    ctx.stroke();
  });
  if (c.pairs != null) {
    centre(ctx, fmt(c.pairs), 1410, 900, 150, GOLD);
    centredLabel(ctx, "Pairs of us wrote together", 1466);
  }
  centre(ctx, `${fmt(c.papers)} papers. One song.`, 1590, 700, 54, INK);
  if (c.band) centre(ctx, `Our fictional music persona: ${c.band.artist}`, 1668, 500, 34, MUTED, 26);
}

// Five themes: the top themes as coloured waves of dots weaving through each other. Each wave's
// dots are in proportion to its share of the theme counts (a paper can be in several themes).
function drawThemes(ctx, c, logo) {
  goldGlow(ctx, W / 2, 740, 760, 0.22);
  header(ctx, logo, c.year);
  centredLabel(ctx, "Our year in harmony", 250);
  const themes = c.themes.slice(0, 5);
  const total = themes.reduce((a, t) => a + t.count, 0) || 1;
  const dots = c.researchPapers || c.papers;
  const top = 330, bottom = 1170, mid = (top + bottom) / 2, amp = (bottom - top) / 2 - 40;
  themes.forEach((t, k) => {
    const n = Math.max(2, Math.round((t.count / total) * dots));
    const phase = (k / themes.length) * Math.PI * 2;
    ctx.fillStyle = THEME_COLORS[k % THEME_COLORS.length];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const x = PAD + u * (W - 2 * PAD);
      const jitter = (((i * 7919) % 13) - 6) * 2.2;
      const y = mid + amp * Math.sin(u * Math.PI * 3 + phase) * (0.35 + 0.65 * Math.sin(u * Math.PI)) + jitter;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.globalAlpha = 1;
  centre(ctx, `${["No", "One", "Two", "Three", "Four", "Five"][themes.length] || themes.length} themes, one song`, 1290, 800, 64, INK);
  // Legend, one theme per row, as a centred block.
  ctx.font = font(600, 32);
  const legendW = Math.min(W - 2 * PAD, 40 + Math.max(0, ...themes.map((t) => ctx.measureText(t.name).width)));
  const lx = (W - legendW) / 2;
  themes.forEach((t, k) => {
    const y = 1380 + k * 58;
    ctx.beginPath();
    ctx.arc(lx + 12, y - 12, 12, 0, Math.PI * 2);
    ctx.fillStyle = THEME_COLORS[k % THEME_COLORS.length];
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillText(fitText(ctx, t.name, legendW - 40, 600, 32, 24), lx + 40, y);
  });
  centre(ctx, c.band ? `${fmt(c.papers)} papers · ${c.band.artist}` : `${fmt(c.papers)} papers`, 1700, 700, 40, GOLD, 30);
}

// The cards on offer. `available` says whether the data has what the card needs.
export const CARDS = [
  { id: "band", name: "Band photo", draw: drawBand, available: (c) => Boolean(c.band) },
  { id: "constellation", name: "Constellation", draw: drawRing, available: (c) => Boolean(c.network) },
  { id: "themes", name: "Five themes", draw: drawThemes, available: (c) => c.themes.length >= 2 },
];

export async function drawCard(card, c, logo) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  await card.draw(ctx, c, logo);
  footer(ctx);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

const LINK_TEXT = `For VALIANT's full year in review, visit ${SITE_URL}.`;

function altText(id, c) {
  const head = `VALIANT Wrapped ${c.year} card.`;
  if (id === "constellation") {
    return [head, "A ring of gold dots joined by threads: VALIANT members who wrote papers together, without names.",
      c.pairs != null ? `${fmt(c.pairs)} pairs of us wrote together.` : "",
      `${fmt(c.papers)} papers. One song.`,
      c.band ? `Our fictional music persona: ${c.band.artist}.` : "", LINK_TEXT].filter(Boolean).join(" ");
  }
  if (id === "themes") {
    return [head, "Coloured waves of dots weaving together, one per theme.",
      `Our year in harmony: ${c.themes.slice(0, 5).map((t) => t.name).join(", ")}.`,
      `${fmt(c.papers)} papers.`, LINK_TEXT].join(" ");
  }
  return [head,
    c.band ? `Our fictional music persona: ${c.band.artist}, shown as a band playing on a porch. ${c.band.tagline || ""}`.trim() : "",
    `${fmt(c.papers)} papers`
      + (c.teamSize != null ? `, ${fmt(c.teamSize)} authors on a typical paper` : "")
      + (c.openShare != null ? `, ${Math.round(c.openShare * 100)}% free to read.` : "."),
    "Played together, by all of us.", LINK_TEXT].filter(Boolean).join(" ");
}

// The block on the thank-you slide: the cards to pick from, then Download PNG, and Share where
// the browser can share image files.
export function renderShare(summary, sections) {
  const c = cardContent(summary, sections);
  const cards = CARDS.filter((card) => card.available(c));
  const download = el("a", { class: "button share-download", "aria-disabled": "true" }, "Download PNG");
  const share = el("button", { class: "button share-native", type: "button", hidden: "" }, "Share");
  const status = el("p", { class: "share-status", role: "status" });
  const ready = new Map(); // card id -> { url, file, id, name }
  let chosen = cards[0]?.id;

  const options = cards.map((card) => {
    const img = el("img", { class: "share-thumb", alt: altText(card.id, c), width: "270", height: "480" });
    const button = el("button", { class: "share-option", type: "button", "aria-pressed": String(card.id === chosen),
      "data-card": card.id }, img, el("span", { class: "share-option-name" }, card.name));
    button.addEventListener("click", () => choose(card.id));
    return { card, img, button };
  });

  function choose(id) {
    chosen = id;
    for (const o of options) o.button.setAttribute("aria-pressed", String(o.card.id === id));
    const r = ready.get(id);
    if (r) {
      download.href = r.url;
      download.setAttribute("download", r.file.name);
      download.removeAttribute("aria-disabled");
    } else {
      download.removeAttribute("href");
      download.setAttribute("aria-disabled", "true");
    }
  }

  const cardName = () => cards.find((card) => card.id === chosen)?.name;
  download.addEventListener("click", () => {
    if (ready.has(chosen)) countEvent(`downloaded-card-${chosen}`, `Downloaded card: ${cardName()}`);
  });
  share.addEventListener("click", async () => {
    const r = ready.get(chosen);
    if (!r) return;
    try {
      await navigator.share({ files: [r.file], title: `VALIANT Wrapped ${c.year}`,
        text: `VALIANT Wrapped ${c.year}: ${fmt(c.papers)} papers, played together by all of us. `
          + (c.band ? `Our fictional music persona: ${c.band.artist}. ` : "")
          + `For VALIANT's full year in review, visit https://${SITE_URL}/` });
      countEvent(`shared-card-${r.id}`, `Shared card: ${r.name}`); // only once the share went through
    } catch (err) {
      // Closing the share sheet is not an error; anything else falls back to the download.
      if (err?.name !== "AbortError") download.click();
    }
  });

  const block = el("div", { class: "share" },
    el("p", { class: "share-title" }, `Our ${c.year} in one card`),
    el("p", { class: "share-lede" }, "Pick a card, then download it or share it on social media."),
    el("div", { class: "share-options", role: "group", "aria-label": "Choose a card" }, ...options.map((o) => o.button)),
    el("div", { class: "share-actions" }, download, share),
    status);

  if (!cards.length) {
    status.textContent = "The cards need data that is not available yet.";
    download.remove();
    return block;
  }

  // Draw once the page is idle so the earlier slides are not held up.
  const later = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
  later(async () => {
    try {
      if (document.fonts?.ready) await document.fonts.ready;
      const logo = await loadImage("img/valiant-logo.png");
      for (const o of options) {
        const blob = await drawCard(o.card, c, logo);
        if (!blob) throw new Error("canvas.toBlob returned nothing");
        const file = new File([blob], `valiant-wrapped-${c.year}-${o.card.id}.png`, { type: "image/png" });
        const url = URL.createObjectURL(blob);
        ready.set(o.card.id, { url, file, id: o.card.id, name: o.card.name });
        o.img.src = url;
        if (o.card.id === chosen) choose(chosen);
        if (share.hidden && navigator.canShare?.({ files: [file] })) share.hidden = false;
      }
    } catch (err) {
      console.error(err);
      status.textContent = "Sorry, the cards could not be drawn in this browser.";
      download.remove();
      share.remove();
    }
  });
  return block;
}
