// Play buttons for the album tracklist. Songs are optional: site/audio/<genre_id>/tracks.json
// lists them by song title, and a track without an entry simply has no button.
//   [{ "title": "Porch Song", "file": "02-porch-song.mp3" }]
// Audio loads only when a visitor presses play, never on page load.
import { el } from "./util.js";

const ICONS = { play: "M8 5v14l11-7z", pause: "M6 5h4v14H6zM14 5h4v14h-4z" };

function icon(name) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

// `rows` are the tracklist <li>s, in the same order as `tracks`. `root` is the album slide.
export async function addPlayButtons(root, rows, tracks, genreId) {
  const base = `audio/${genreId}/`;
  let songs;
  try {
    const res = await fetch(`${base}tracks.json`);
    if (!res.ok) return;
    songs = await res.json();
  } catch { return; }

  const byTitle = new Map(songs.map((s) => [s.title, s]));
  const items = tracks.flatMap((t, i) => {
    const song = byTitle.get(t.title);
    return song ? [{ title: t.title, song, row: rows[i] }] : [];
  });
  if (!items.length) return;

  const audio = new Audio();
  audio.preload = "none";
  let current = null;

  function show() {
    for (const it of items) {
      const on = it === current;
      const playing = on && !audio.paused;
      it.row.classList.toggle("track-current", on);
      it.button.replaceChildren(icon(playing ? "pause" : "play"));
      it.button.setAttribute("aria-label", `${playing ? "Pause" : "Play"} ${it.title}`);
      if (!on) it.row.style.removeProperty("--played");
    }
  }

  function play(it) {
    if (it !== current) {
      current = it;
      it.row.classList.remove("track-error");
      it.row.style.setProperty("--played", "0");
      audio.src = base + encodeURIComponent(it.song.file);
    }
    audio.play().catch((err) => {
      // Pressing another button while a song loads aborts it; that is not a failure.
      if (err.name === "AbortError" || it !== current) return;
      it.row.classList.add("track-error");
      it.button.title = "This song could not be played";
      current = null;
      show();
    });
  }

  for (const it of items) {
    it.button = el("button", { class: "track-play", type: "button" });
    it.button.addEventListener("click", () => {
      if (it === current && !audio.paused) audio.pause(); else play(it);
    });
    it.row.querySelector(".track-no").after(it.button);
  }
  root.querySelector(".album").classList.add("has-audio");

  audio.addEventListener("play", show);
  audio.addEventListener("pause", show);
  audio.addEventListener("timeupdate", () => {
    if (current && audio.duration) {
      current.row.style.setProperty("--played", String(audio.currentTime / audio.duration));
    }
  });
  // Like an album: roll on to the next song, and stop after the last one.
  audio.addEventListener("ended", () => {
    const next = items[items.indexOf(current) + 1];
    if (next) play(next); else { current = null; show(); }
  });

  // Stop the music when the visitor leaves the album slide or the tab.
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) audio.pause();
  }).observe(root.querySelector(".tracklist"));
  document.addEventListener("visibilitychange", () => { if (document.hidden) audio.pause(); });

  root.querySelector(".tracklist").after(el("p", { class: "trait-detail" },
    "♪ Songs are short clips of royalty-free music from Pixabay."));
  show();
}
