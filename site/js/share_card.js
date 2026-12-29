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

function label(ctx, text, x, y) {
  ctx.fillStyle = MUTED;
  ctx.font = font(700, 28);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
  ctx.fillText(text.toUpperCase(), x, y);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}

// Pulls what the card shows out of the JSON. Anything missing is just left off the card.
export function cardContent(summary, sections) {
  const band = sections.music_personality?.status === "ready" ? sections.music_personality : null;
  return {
    year: summary.year,
    papers: summary.publications,
    teamSize: summary.authors_per_paper?.median,
    openShare: summary.open_access?.share,
    band: band && { artist: band.artist, tagline: band.tagline, genreId: band.genre_id },
  };
}

// Draw an image to cover the box (like CSS object-fit: cover).
function cover(ctx, img, x, y, w, h) {
  const iw = img.naturalWidth || w, ih = img.naturalHeight || h; // an SVG may report no size
  const s = Math.max(w / iw, h / ih);
  const sw = w / s, sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

// The community as one band: the band photo full width, the band's name and tagline, three
// numbers about all of us, and the link to the full year in review. No individual names.
export async function drawCard(c) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "alphabetic";

  const id = c.band?.genreId;
  const [logo, photo] = await Promise.all([
    loadImage("img/valiant-logo.png"),
    id ? firstImage(`img/bands/${id}-artist.jpg`, `img/bands/${id}-album.jpg`, `img/bands/${id}.svg`) : null,
  ]);

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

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
    const glow = ctx.createRadialGradient(W / 2, 640, 40, W / 2, 640, 760);
    glow.addColorStop(0, "rgba(207,175,114,0.38)");
    glow.addColorStop(1, "rgba(207,175,114,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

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

  ctx.textAlign = "center";
  if (c.band) {
    label(ctx, "If our year were a band", W / 2, 1120);
    ctx.fillStyle = GOLD;
    ctx.fillText(fitText(ctx, c.band.artist, W - 2 * PAD, 900, 110, 64), W / 2, 1236);
    if (c.band.tagline) {
      ctx.fillStyle = INK;
      ctx.fillText(fitText(ctx, c.band.tagline, W - 2 * PAD, 500, 34, 26), W / 2, 1306);
    }
  }

  // Three numbers about all of us.
  const stats = [
    [fmt(c.papers), ["papers"]],
    c.teamSize != null ? [fmt(c.teamSize), ["authors on a", "typical paper"]] : null,
    c.openShare != null ? [`${Math.round(c.openShare * 100)}%`, ["free to", "read"]] : null,
  ].filter(Boolean);
  const tileW = (W - 2 * PAD) / stats.length;
  stats.forEach(([value, lines], i) => {
    const cx = PAD + tileW * (i + 0.5);
    ctx.fillStyle = GOLD;
    ctx.fillText(fitText(ctx, value, tileW - 20, 900, 96, 64), cx, 1490);
    ctx.fillStyle = MUTED;
    ctx.font = font(600, 28);
    lines.forEach((line, k) => ctx.fillText(line, cx, 1542 + k * 36));
  });

  ctx.fillStyle = INK;
  ctx.font = font(700, 44);
  ctx.fillText("Played together, by all of us.", W / 2, 1690);

  // Footer: where to see the rest.
  ctx.fillStyle = MUTED;
  ctx.font = font(500, 30);
  ctx.fillText("For VALIANT’s full year in review, visit:", W / 2, 1800);
  ctx.fillStyle = GOLD;
  ctx.font = font(700, 34);
  ctx.fillText(SITE_URL, W / 2, 1852);
  ctx.textAlign = "left";

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

function altText(c) {
  const parts = [`VALIANT Wrapped ${c.year} card.`];
  if (c.band) parts.push(`If our year were a band: ${c.band.artist}, shown as a folk band playing on a porch. ${c.band.tagline || ""}`.trim());
  parts.push(`${fmt(c.papers)} papers`
    + (c.teamSize != null ? `, ${fmt(c.teamSize)} authors on a typical paper` : "")
    + (c.openShare != null ? `, ${Math.round(c.openShare * 100)}% free to read.` : "."));
  parts.push(`Played together, by all of us. For VALIANT's full year in review, visit ${SITE_URL}.`);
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
              text: `VALIANT Wrapped ${c.year}: ${fmt(c.papers)} papers, played together by all of us. `
                + `For VALIANT's full year in review, visit https://${SITE_URL}/` });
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
