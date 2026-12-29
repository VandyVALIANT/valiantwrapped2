// "Our fictional music persona": genre, artist name, bio and audio-feature bars from
// data/music_personality.json. All text is templated by the pipeline (no AI).
import { comingSoon, el, fmt, slide } from "../util.js";
import { addPlayButtons } from "../player.js";

export const NAME = "music_personality";
const EYEBROW = "If our year were a band";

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
  // The answer to the question that opens the story (see interludes.js).
  const answer = el("p", { class: "persona-lede" }, `Every clue from the year, played by one band. This is what our ${data.year} sounded like.`);

  // Band photo from site/img/bands/<genre_id>-artist.jpg when the genre has one, else the
  // genre's album cover <genre_id>.svg. Static files of fictional people; nothing generated at runtime.
  const cover = el("img", { class: "band-cover", src: `img/bands/${data.genre_id}-artist.jpg`,
    alt: `${data.artist}, a fictional ${data.genre} band, playing on a porch at sunset`, width: "400", height: "400" });
  cover.addEventListener("error", () => {
    if (cover.dataset.fallback) return cover.remove();
    cover.dataset.fallback = "1";
    cover.alt = `Album cover for ${data.artist}, ${data.genre}`;
    cover.src = `img/bands/${data.genre_id}.svg`;
  });

  const card = el("div", { class: "band-card" }, cover, el("div", { class: "band-text" },
    el("p", { class: "band-genre" }, data.genre),
    el("p", { class: "band-artist" }, data.artist),
    el("p", { class: "band-tagline" }, data.tagline),
    el("p", { class: "band-bio" }, data.bio),
    data.album
      ? el("p", { class: "band-album" }, "Latest release: ",
          el("strong", {}, `“${data.album.title}”`), " (tracklist on the next slide)")
      : null));

  const missing = data.unavailable_traits?.length
    ? el("p", { class: "trait-detail" }, "Not scored: ",
        data.unavailable_traits.map((m) => `${m.label} (${m.reason})`).join(" "))
    : null;

  const features = el("details", { class: "band-features", open: "" },
    el("summary", {}, "How we picked the genre"),
    el("ul", { class: "traits" }, ...data.traits.map(traitRow)),
    missing,
    el("p", { class: "trait-detail" }, `${data.method} Based on ${data.denominator}.`));

  const out = [slide(NAME, EYEBROW, "Meet our fictional music persona", answer, card, features)];
  if (data.album?.tracks?.length) out.push(albumSlide(data));
  return out;
}

// "Recently released": the band's album, with the top author keywords as its tracklist.
function albumSlide(data) {
  const a = data.album;
  // Album art from site/img/bands/<genre_id>-album.jpg when the genre has one, else the drawn cover.
  const cover = el("img", { class: "album-cover", src: `img/bands/${data.genre_id}-album.jpg`,
    alt: `Cover of “${a.title}” by ${data.artist}`, width: "400", height: "400" });
  cover.addEventListener("error", () => {
    if (cover.dataset.fallback) return cover.remove();
    cover.dataset.fallback = "1";
    cover.src = `img/bands/${data.genre_id}.svg`;
  });

  const tracks = el("ol", { class: "tracklist" }, ...a.tracks.map((t) =>
    el("li", {},
      el("span", { class: "track-no" }, String(t.number).padStart(2, "0")),
      el("span", { class: "track-title" }, t.title,
        el("span", { class: "track-source" }, t.blurb || "")),
      el("span", { class: "track-len", title: `${t.papers} ${t.papers === 1 ? "paper" : "papers"}` },
        `${fmt(t.plays ?? 0)} ${t.plays === 1 ? "play" : "plays"}`))));

  const info = el("div", { class: "album-info" },
    el("p", { class: "band-genre" }, "Album"),
    el("p", { class: "album-title" }, a.title),
    el("p", { class: "album-meta" },
      [data.artist, data.year, `${a.tracks.length} tracks`, data.genre].filter(Boolean).join(" · ")),
    el("div", { class: "tracklist-head", "aria-hidden": "true" },
      el("span", {}, "#"), el("span", {}, "Title"), el("span", {}, "Total plays")),
    tracks,
    el("p", { class: "trait-detail" }, a.note));

  const out = slide(`${NAME}_album`, "Recently released", `New from ${data.artist}`,
    el("div", { class: "album" }, cover, info));
  addPlayButtons(out, [...tracks.children], a.tracks, data.genre_id);
  return out;
}
