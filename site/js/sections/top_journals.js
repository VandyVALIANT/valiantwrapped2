// Two slides from data/top_journals.json: the top journals as piles of issues (one copy per paper),
// then the conferences on a map (conference_map.js).
import { comingSoon, el, fmt, pct, slide } from "../util.js";
import * as conferenceMap from "./conference_map.js";

export const NAME = "top_journals";

const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
// One decimal under 10% so close journals (3.8% vs 3.2%) don't all read "3%".
export const sharePct = (x) => (x < 0.1 ? `${(x * 100).toFixed(1)}%` : pct(x));

// Our own simple cover art, by position in the list. Not the journals' real covers.
const COVERS = [
  { bg: "#cfaf72", ink: "#15120b", art: '<circle cx="50" cy="62" r="34"/><circle cx="50" cy="62" r="24"/><circle cx="50" cy="62" r="14"/><circle cx="50" cy="62" r="4"/>' },
  { bg: "#1f3a5f", ink: "#f5f2ea", art: '<path d="M0 40q12-14 25 0t25 0 25 0 25 0M0 56q12-14 25 0t25 0 25 0 25 0M0 72q12-14 25 0t25 0 25 0 25 0M0 88q12-14 25 0t25 0 25 0 25 0"/>' },
  { bg: "#8a3b1f", ink: "#f5f2ea", art: '<path d="M50 28v68M16 62h68M26 38l48 48M74 38L26 86"/><circle cx="50" cy="62" r="34"/>' },
  { bg: "#ece4d2", ink: "#1b1812", art: '<path d="M10 94L34 40l20 34 14-22 22 42zM10 94h80"/>' },
  { bg: "#1f5145", ink: "#f5f2ea", art: '<path d="M20 32h60v60H20zM32 44h36v36H32zM44 56h12v12H44z"/>' },
];

function pile(v, i, year) {
  const look = COVERS[i % COVERS.length];
  const copies = Math.min(v.papers, 40);
  const cover = el("div", { class: "cover" });
  cover.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">${look.art}</svg>`;
  cover.prepend(el("span", { class: "cover-name" }, v.name));
  cover.append(el("span", { class: "cover-year" }, year));
  const stack = el("div", { class: "pile", "aria-hidden": "true",
    style: `--bg:${look.bg};--ink-on:${look.ink};--copies:${copies - 1}` },
    // The furthest copy goes in first, so the front cover ends up on top.
    ...Array.from({ length: copies - 1 }, (_, k) => el("i", { style: `--k:${copies - 1 - k}` })), cover);
  return el("li", { class: "journal" }, stack,
    el("div", { class: "journal-text" },
      el("strong", { class: "journal-name" }, v.name),
      el("span", { class: "journal-share" }, sharePct(v.share)),
      el("span", { class: "journal-label" }, "of our journal papers"),
      el("span", { class: "journal-meta" }, plural(v.papers, "paper", "papers"),
        v.citations ? ` · ${plural(v.citations, "citation", "citations")}` : "")));
}

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status === "unavailable") {
    return slide(NAME, "Where we published", title, el("p", { class: "lede" }, data.reason));
  }
  if (data?.status !== "ready") return slide(NAME, "Where we published", title, comingSoon(title));

  const j = data.journals;
  const last = j.items[j.items.length - 1];
  const journals = slide(NAME, "Where we published", title,
    el("p", { class: "lede journals-lede" },
      `Our ${fmt(j.papers)} journal papers appeared in ${plural(j.distinct, "journal", "different journals")}. `
        + "These carried the most. Each copy in a pile is one paper."),
    el("ol", { class: "journals" }, ...j.items.map((v, i) => pile(v, i, data.year))),
    el("p", { class: "venue-note" },
      j.tied_beyond ? `${plural(j.tied_beyond, "other journal also", "other journals also")} had ${plural(last.papers, "paper", "papers")}. ` : "",
      data.note, " The covers are illustrations, not the journals' own."));
  return [journals, conferenceMap.render(data.conferences)];
}
