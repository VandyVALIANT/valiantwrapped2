// "If VALIANT were a band": genre, artist name, bio and audio-feature bars from
// data/music_personality.json. All text is templated by the pipeline (no AI).
import { comingSoon, el, slide } from "../util.js";

export const NAME = "music_personality";
const EYEBROW = "If VALIANT were a band";

function traitRow(t) {
  const score = Math.round(t.score * 100);
  return el("li", { class: "trait" },
    el("div", { class: "trait-head" },
      el("span", { class: "trait-label" }, t.label),
      el("span", { class: "trait-display" }, t.display)),
    el("div", { class: "trait-bar", role: "meter", "aria-label": t.label,
      "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(score),
      "aria-valuetext": `${score} out of 100: ${t.display}` },
      el("span", { style: `width:${score}%` })),
    el("p", { class: "trait-detail" }, t.detail));
}

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status === "unavailable") {
    return slide(NAME, EYEBROW, title, el("p", { class: "coming-soon" }, data.reason));
  }
  if (data?.status !== "ready") return slide(NAME, EYEBROW, title, comingSoon(title));

  // One hand-drawn SVG cover per genre in site/img/bands/<genre_id>.svg (static, no AI).
  const cover = el("img", { class: "band-cover", src: `img/bands/${data.genre_id}.svg`,
    alt: `Album cover for ${data.artist}, ${data.genre}`, width: "400", height: "400" });
  cover.addEventListener("error", () => cover.remove());

  const card = el("div", { class: "band-card" }, cover, el("div", { class: "band-text" },
    el("p", { class: "band-genre" }, data.genre),
    el("p", { class: "band-artist" }, data.artist),
    el("p", { class: "band-tagline" }, data.tagline),
    el("p", { class: "band-bio" }, data.bio),
    data.album
      ? el("p", { class: "band-album" }, "Debut album: ",
          el("strong", {}, `“${data.album.title}”`),
          ` (the keyword on ${data.album.papers} papers)`)
      : null));

  const missing = data.unavailable_traits?.length
    ? el("p", { class: "trait-detail" }, "Not scored: ",
        data.unavailable_traits.map((m) => `${m.label} (${m.reason})`).join(" "))
    : null;

  const features = el("details", { class: "band-features" },
    el("summary", {}, "How we picked the genre"),
    el("ul", { class: "traits" }, ...data.traits.map(traitRow)),
    missing,
    el("p", { class: "trait-detail" }, `${data.method} Based on ${data.denominator}.`));

  return slide(NAME, EYEBROW, title, card, features);
}
