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

// Word-wrap into at most maxLines lines; the last line is ellipsised if text is left over.
function wrapLines(ctx, text, maxWidth, maxLines) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth || !line) line = test;
    else { lines.push(line); line = word; }
  }
  lines.push(line);
  if (lines.length <= maxLines) return lines;
  let last = lines.slice(maxLines - 1).join(" ");
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
  return [...lines.slice(0, maxLines - 1), `${last.trimEnd()}…`];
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

// A numbered top-5 list: gold rank, then the names, all at one size that fits the longest
// (down to 30px); anything still too long is ellipsised.
function rankedList(ctx, title, names, x, y, width) {
  label(ctx, title, x, y);
  const top = names.slice(0, 5);
  const nameW = width - 48;
  let size = 38;
  ctx.font = font(700, size);
  while (size > 30 && top.some((n) => ctx.measureText(n).width > nameW)) ctx.font = font(700, --size);
  top.forEach((name, i) => {
    const rowY = y + 66 + i * 58;
    ctx.fillStyle = GOLD;
    ctx.font = font(800, 38);
    ctx.fillText(String(i + 1), x, rowY);
    ctx.fillStyle = INK;
    ctx.fillText(fitText(ctx, name, nameW, 700, size, size), x + 48, rowY);
  });
}

// Pulls what the card shows out of the section JSON. Any missing section is just left off.
export function cardContent(summary, sections) {
  const authors = sections.top_authors?.status === "ready" ? sections.top_authors : null;
  const subjects = sections.top_subjects?.status === "ready" ? sections.top_subjects.items : null;
  const journals = sections.top_journals?.status === "ready" ? sections.top_journals.journals?.items : null;
  const band = sections.music_personality?.status === "ready" ? sections.music_personality : null;
  const names = (list) => list?.entries?.map((e) => e.members.join(" & ")) || [];
  // Journals tied for first are all named.
  const topJournals = journals?.filter((j) => j.rank === 1).map((j) => j.name) || [];
  return {
    year: summary.year,
    papers: summary.publications,
    through: summary.pace?.through,
    publishers: names(authors?.publishers),
    cited: names(authors?.cited),
    subjects: subjects?.map((s) => s.name) || [],
    journal: topJournals.join(" and "),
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
  const glow = ctx.createRadialGradient(W / 2, 560, 40, W / 2, 560, 760);
  glow.addColorStop(0, "rgba(207,175,114,0.38)");
  glow.addColorStop(1, "rgba(207,175,114,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Header: logo + "VALIANT Wrapped 2026".
  let x = PAD;
  if (logo) {
    ctx.drawImage(logo, PAD, 66, 104, 100);
    x += 128;
  }
  ctx.font = font(800, 60);
  ctx.fillStyle = INK;
  ctx.fillText("VALIANT", x, 142);
  x += ctx.measureText("VALIANT ").width;
  ctx.fillStyle = GOLD;
  ctx.fillText("Wrapped", x, 142);
  x += ctx.measureText("Wrapped ").width;
  ctx.fillStyle = INK;
  ctx.fillText(String(c.year), x, 142);

  // Album art and the band.
  let y = 220;
  if (c.band) {
    const size = 480;
    const ax = (W - size) / 2;
    if (art) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 60;
      ctx.shadowOffsetY = 20;
      roundRect(ctx, ax, y, size, size, 24);
      ctx.fillStyle = BG;
      ctx.fill();
      ctx.restore();
      ctx.save();
      roundRect(ctx, ax, y, size, size, 24);
      ctx.clip();
      ctx.drawImage(art, ax, y, size, size);
      ctx.restore();
      y += size;
    }
    ctx.textAlign = "center";
    label(ctx, `If our year were a band`, W / 2, y + 70);
    ctx.fillStyle = GOLD;
    ctx.fillText(fitText(ctx, c.band.artist, W - 2 * PAD, 800, 72, 48), W / 2, y + 140);
    ctx.fillStyle = MUTED;
    ctx.fillText(fitText(ctx, c.band.genre, W - 2 * PAD, 500, 36, 28), W / 2, y + 188);
    ctx.textAlign = "left";
    y += 230;
  }

  // Divider.
  ctx.fillStyle = "rgba(207,175,114,0.35)";
  ctx.fillRect(PAD, y, W - 2 * PAD, 2);
  y += 80;

  // Row 1: top publishers | most cited per paper.
  const colW = (W - 2 * PAD - 60) / 2;
  const col2 = PAD + colW + 60;
  if (c.publishers.length || c.cited.length) {
    if (c.publishers.length) rankedList(ctx, "Top publishers", c.publishers, PAD, y, colW);
    if (c.cited.length) rankedList(ctx, "Most cited per paper", c.cited, col2, y, colW);
    y += 66 + 5 * 58 + 40;
  }

  // Row 2: top subject areas (wider, the names are long) | papers + top journal.
  const subW = 560;
  const col3 = PAD + subW + 50;
  const rightW = W - PAD - col3;
  if (c.subjects.length) rankedList(ctx, "Top subject areas", c.subjects, PAD, y, subW);
  label(ctx, "Papers", col3, y);
  ctx.fillStyle = GOLD;
  ctx.font = font(900, 132);
  ctx.fillText(fmt(c.papers), col3 - 4, y + 132);
  if (c.journal) {
    label(ctx, "Top journal", col3, y + 210);
    ctx.fillStyle = INK;
    ctx.font = font(700, 34);
    wrapLines(ctx, c.journal, rightW, 3).forEach((line, i) => ctx.fillText(line, col3, y + 260 + i * 42));
  }

  // Footer.
  ctx.textAlign = "center";
  ctx.fillStyle = MUTED;
  ctx.font = font(500, 28);
  const asOf = c.through
    ? `Scopus data through ${new Date(`${c.through}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`
    : "Scopus data";
  ctx.fillText(asOf, W / 2, H - 112);
  ctx.fillStyle = GOLD;
  ctx.font = font(700, 30);
  ctx.fillText(SITE_URL, W / 2, H - 66);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

function altText(c) {
  const parts = [`VALIANT Wrapped ${c.year} summary card: ${fmt(c.papers)} papers.`];
  if (c.publishers.length) parts.push(`Top publishers: ${c.publishers.slice(0, 5).join(", ")}.`);
  if (c.cited.length) parts.push(`Most cited per paper: ${c.cited.slice(0, 5).join(", ")}.`);
  if (c.subjects.length) parts.push(`Top subject areas: ${c.subjects.slice(0, 5).join(", ")}.`);
  if (c.journal) parts.push(`Top journal: ${c.journal}.`);
  if (c.band) parts.push(`If our year were a band: ${c.band.artist}, ${c.band.genre}.`);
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
