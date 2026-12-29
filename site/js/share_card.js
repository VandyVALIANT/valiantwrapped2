// Shareable "Wrapped" summary card: a 1080x1920 portrait PNG (Stories size) drawn on a canvas in
// the visitor's browser from the same JSON the slides use. Nothing is sent anywhere; the PNG is
// downloaded, or handed to the device's share sheet where the Web Share API accepts files.
import { el, fmt } from "./util.js";

const W = 1080;
const H = 1920;
const PAD = 80;
const GOLD = "#cfaf72";
const INK = "#f5f2ea";
const MUTED = "#b5ada0";
const BG = "#0d0d0d";
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SITE_URL = "vandyvaliant.github.io/valiantwrapped2";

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

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function label(ctx, text, x, y) {
  ctx.fillStyle = MUTED;
  ctx.font = font(700, 28);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
  ctx.fillText(text.toUpperCase(), x, y);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}

// A short numbered list (top 3): gold rank, then the names, all at one size that fits the
// longest (down to 30px); anything still too long is ellipsised.
function rankedList(ctx, title, names, x, y, width, count = 3) {
  label(ctx, title, x, y);
  const top = names.slice(0, count);
  const nameW = width - 50;
  let size = 42;
  ctx.font = font(700, size);
  while (size > 30 && top.some((n) => ctx.measureText(n).width > nameW)) ctx.font = font(700, --size);
  top.forEach((name, i) => {
    const rowY = y + 70 + i * 62;
    ctx.fillStyle = GOLD;
    ctx.font = font(800, 42);
    ctx.fillText(String(i + 1), x, rowY);
    ctx.fillStyle = INK;
    ctx.fillText(fitText(ctx, name, nameW, 700, size, size), x + 50, rowY);
  });
}

// How many dots each column of the sound wave gets: a fixed, music-like envelope scaled so the
// columns add up to exactly `total` (one dot per paper), capped at `maxPerCol`.
function waveColumns(total, cols, maxPerCol) {
  const shape = Array.from({ length: cols }, (_, i) => {
    const t = i / (cols - 1);
    const env = Math.sin(Math.PI * t) ** 0.6; // quiet at the ends, loud in the middle
    const beat = 0.55 + 0.45 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.23));
    return 0.15 + env * beat;
  });
  const sum = shape.reduce((a, b) => a + b, 0);
  const exact = shape.map((v) => (v / sum) * total);
  const out = exact.map((v) => Math.min(maxPerCol, Math.floor(v)));
  // Hand out what is left, biggest remainders first, without passing the cap.
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = exact.map((v, i) => [v - Math.floor(v), i]).sort((p, q) => q[0] - p[0]).map((p) => p[1]);
  while (left > 0) {
    let placed = false;
    for (const i of order) {
      if (left === 0) break;
      if (out[i] < maxPerCol) { out[i]++; left--; placed = true; }
    }
    if (!placed) break; // more papers than the wave can hold; the caption still gives the count
  }
  return out;
}

// One gold dot per paper, stacked into a sound wave centred on cy.
function drawWave(ctx, total, cy) {
  const pitch = 14;
  const cols = Math.floor((W - 2 * PAD) / pitch);
  const maxPerCol = 15;
  const counts = waveColumns(total, cols, maxPerCol);
  const x0 = (W - (cols - 1) * pitch) / 2;
  counts.forEach((n, i) => {
    const x = x0 + i * pitch;
    for (let k = 0; k < n; k++) {
      const y = cy + (k - (n - 1) / 2) * pitch;
      const fade = 1 - Math.abs(k - (n - 1) / 2) / (maxPerCol / 2 + 1);
      ctx.globalAlpha = 0.45 + 0.55 * fade;
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(x, y, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.globalAlpha = 1;
}

// Pulls what the card shows out of the section JSON. Any missing section is just left off.
export function cardContent(summary, sections) {
  const authors = sections.top_authors?.status === "ready" ? sections.top_authors : null;
  const subjects = sections.top_subjects?.status === "ready" ? sections.top_subjects.items : null;
  const band = sections.music_personality?.status === "ready" ? sections.music_personality : null;
  const names = (list) => list?.entries?.map((e) => e.members.join(" & ")) || [];
  return {
    year: summary.year,
    papers: summary.publications,
    citations: summary.citations?.total,
    openShare: summary.open_access?.share,
    through: summary.pace?.through,
    publishers: names(authors?.publishers),
    cited: names(authors?.cited),
    theme: subjects?.[0]?.name || "",
    band: band && { artist: band.artist, genre: band.genre, genreId: band.genre_id },
  };
}

export async function drawCard(c) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "alphabetic";

  const [logo, art] = await Promise.all([
    loadImage("img/valiant-logo.png"),
    c.band ? firstImage(`img/bands/${c.band.genreId}-album.jpg`, `img/bands/${c.band.genreId}.svg`) : null,
  ]);

  // Background: black with a warm gold glow behind the album art.
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 520, 40, W / 2, 520, 820);
  glow.addColorStop(0, "rgba(207,175,114,0.40)");
  glow.addColorStop(1, "rgba(207,175,114,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Header: logo + "VALIANT Wrapped 2026", centred.
  ctx.font = font(800, 50);
  const words = [["VALIANT ", INK], ["Wrapped ", GOLD], [String(c.year), INK]];
  const textW = words.reduce((w, [t]) => w + ctx.measureText(t).width, 0);
  const logoW = logo ? 92 : 0;
  let x = (W - textW - logoW) / 2;
  if (logo) { ctx.drawImage(logo, x, 64, 76, 73); x += logoW; }
  for (const [t, colour] of words) {
    ctx.fillStyle = colour;
    ctx.fillText(t, x, 118);
    x += ctx.measureText(t).width;
  }

  // Album art, big, with the band under it.
  let y = 180;
  if (c.band) {
    const size = 600;
    const ax = (W - size) / 2;
    if (art) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.65)";
      ctx.shadowBlur = 70;
      ctx.shadowOffsetY = 24;
      roundRect(ctx, ax, y, size, size, 28);
      ctx.fillStyle = BG;
      ctx.fill();
      ctx.restore();
      ctx.save();
      roundRect(ctx, ax, y, size, size, 28);
      ctx.clip();
      ctx.drawImage(art, ax, y, size, size);
      ctx.restore();
      y += size;
    }
    ctx.textAlign = "center";
    label(ctx, "If our year were a band", W / 2, y + 72);
    ctx.fillStyle = GOLD;
    ctx.fillText(fitText(ctx, c.band.artist, W - 2 * PAD, 800, 84, 52), W / 2, y + 152);
    ctx.textAlign = "left";
    y += 190;
  }

  // The year as a sound wave: one dot per paper.
  drawWave(ctx, c.papers, y + 112);
  y += 230;

  // Three big numbers.
  const stats = [
    [fmt(c.papers), "Papers"],
    c.citations != null ? [fmt(c.citations), "Citations"] : null,
    c.openShare != null ? [`${Math.round(c.openShare * 100)}%`, "Open access"] : null,
  ].filter(Boolean);
  const tileW = (W - 2 * PAD) / stats.length;
  ctx.textAlign = "center";
  stats.forEach(([value, name], i) => {
    const cx = PAD + tileW * (i + 0.5);
    ctx.fillStyle = GOLD;
    ctx.fillText(fitText(ctx, value, tileW - 20, 900, 108, 72), cx, y + 100);
    label(ctx, name, cx, y + 150);
  });
  ctx.textAlign = "left";
  y += 220;

  // Top 3 authors, two ways.
  const colW = (W - 2 * PAD - 60) / 2;
  if (c.publishers.length) rankedList(ctx, "Top publishers", c.publishers, PAD, y, colW);
  if (c.cited.length) rankedList(ctx, "Most cited per paper", c.cited, PAD + colW + 60, y, colW);
  if (c.publishers.length || c.cited.length) y += 70 + 2 * 62 + 70;

  // Top theme as a gold pill.
  if (c.theme) {
    const pre = "Top theme  ";
    const maxText = W - 2 * PAD - 80;
    ctx.font = font(500, 32);
    const preW = ctx.measureText(pre).width;
    const theme = fitText(ctx, c.theme, maxText - preW, 700, 34, 28);
    const themeFont = ctx.font;
    const themeW = ctx.measureText(theme).width;
    const pillW = preW + themeW + 72;
    const px = (W - pillW) / 2;
    roundRect(ctx, px, y, pillW, 72, 36);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.fillStyle = BG;
    ctx.font = font(500, 32);
    ctx.fillText(pre, px + 36, y + 47);
    ctx.font = themeFont;
    ctx.fillText(theme, px + 36 + preW, y + 47);
  }

  // Footer.
  ctx.textAlign = "center";
  ctx.fillStyle = MUTED;
  ctx.font = font(500, 24);
  const asOf = c.through
    ? `Scopus data as of ${new Date(`${c.through}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`
    : "Scopus data";
  ctx.fillText(asOf, W / 2, H - 96);
  ctx.fillStyle = GOLD;
  ctx.font = font(700, 30);
  ctx.fillText(SITE_URL, W / 2, H - 54);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

function altText(c) {
  const parts = [`VALIANT Wrapped ${c.year} summary card.`];
  if (c.band) parts.push(`If our year were a band: ${c.band.artist}.`);
  parts.push(`A sound wave of gold dots, one per paper. ${fmt(c.papers)} papers`
    + (c.citations != null ? `, ${fmt(c.citations)} citations` : "")
    + (c.openShare != null ? `, ${Math.round(c.openShare * 100)}% open access.` : "."));
  if (c.publishers.length) parts.push(`Top publishers: ${c.publishers.slice(0, 3).join(", ")}.`);
  if (c.cited.length) parts.push(`Most cited per paper: ${c.cited.slice(0, 3).join(", ")}.`);
  if (c.theme) parts.push(`Top theme: ${c.theme}.`);
  return parts.join(" ");
}

// The block on the thank-you slide: card preview, Download PNG, and Share where supported.
export function renderShare(summary, sections) {
  const c = cardContent(summary, sections);
  const filename = `valiant-wrapped-${c.year}.png`;
  const preview = el("img", { class: "share-preview", alt: altText(c), width: "270", height: "480" });
  const download = el("a", { class: "button share-download", download: filename, "aria-disabled": "true" }, "Download PNG");
  const share = el("button", { class: "button share-native", type: "button", hidden: "" }, "Share");
  const status = el("p", { class: "share-status", role: "status" });
  const block = el("div", { class: "share" },
    preview,
    el("div", { class: "share-text" },
      el("p", { class: "share-title" }, `Our ${c.year} in one card`),
      el("p", { class: "share-lede" }, "Download our Wrapped card and share it on social media."),
      el("div", { class: "share-actions" }, download, share),
      status));

  // Draw once the page is idle so the earlier slides are not held up.
  const later = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
  later(async () => {
    try {
      if (document.fonts?.ready) await document.fonts.ready;
      const blob = await drawCard(c);
      if (!blob) throw new Error("canvas.toBlob returned nothing");
      const url = URL.createObjectURL(blob);
      preview.src = url;
      download.href = url;
      download.removeAttribute("aria-disabled");
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        share.hidden = false;
        share.addEventListener("click", async () => {
          try {
            await navigator.share({ files: [file], title: `VALIANT Wrapped ${c.year}`,
              text: `VALIANT Wrapped ${c.year}: ${fmt(c.papers)} papers. https://${SITE_URL}/` });
          } catch (err) {
            // Closing the share sheet is not an error; anything else falls back to the download.
            if (err?.name !== "AbortError") download.click();
          }
        });
      }
    } catch (err) {
      console.error(err);
      status.textContent = "Sorry, the card could not be drawn in this browser.";
      download.remove();
    }
  });
  return block;
}
