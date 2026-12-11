// Section for data/top_authors.json: top VALIANT authors, then Dynamic duos and Terrific trios.
// Renders three slides that share the "Top authors" eyebrow.
import { comingSoon, el, fmt, slide } from "../util.js";

export const NAME = "top_authors";

const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

function names(members) {
  const out = [];
  members.forEach((m, i) => {
    if (i) out.push(i === members.length - 1 ? el("span", { class: "duo-amp" }, " & ") : ", ");
    out.push(el("span", { class: "duo-name" }, m));
  });
  return out;
}

function row(d, together) {
  return el("li", { class: "duo" },
    el("span", { class: "duo-rank", "aria-hidden": "true" }, `#${d.rank}`),
    el("span", { class: "duo-names" }, ...names(d.members)),
    el("span", { class: "duo-stats" },
      el("strong", {}, plural(d.papers, "paper", "papers")), together ? " together" : "",
      d.citations ? ` · ${plural(d.citations, "citation", "citations")}` : ""));
}

function list(id, eyebrow, block, lede, together) {
  if (!block.entries.length) {
    return slide(id, eyebrow, block.title,
      el("p", { class: "lede" }, `No research paper this year had enough VALIANT members on it for this list.`));
  }
  const tied = block.tied_beyond_cutoff
    ? ` ${plural(block.tied_beyond_cutoff, "more ties", "more tie")} the last place and ${block.tied_beyond_cutoff === 1 ? "is" : "are"} left out by name order.`
    : "";
  return slide(id, eyebrow, block.title,
    el("p", { class: "lede" }, lede),
    el("ol", { class: "duos" }, ...block.entries.map((d) => row(d, together))),
    el("p", { class: "duos-note" }, block.note + tied));
}

export function render(data) {
  const title = data?.title || "Top authors";
  if (data?.status === "unavailable") {
    return slide(NAME, "Top authors", title, el("p", { class: "lede" }, data.reason));
  }
  if (data?.status !== "ready") return slide(NAME, "Top authors", title, comingSoon(title));
  const { authors, duos, trios } = data;
  return [
    list(NAME, "Top authors", authors,
      `The VALIANT members on the most research papers this year, out of ${plural(authors.publications,
        "research paper", "research papers")} with a VALIANT author.`, false),
    list("dynamic_duos", "Top authors · Better together", duos,
      `The VALIANT pairs who wrote the most research papers together, out of ${plural(duos.publications,
        "research paper", "research papers")} with two or more members.`, true),
    list("terrific_trios", "Top authors · Three's company", trios,
      `The groups of three VALIANT members who wrote the most research papers together, out of ${plural(
        trios.publications, "research paper", "research papers")} with three or more members.`, true),
  ];
}
