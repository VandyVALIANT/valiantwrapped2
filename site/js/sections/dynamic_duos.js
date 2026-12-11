// Section for data/dynamic_duos.json: top pairs of VALIANT members who wrote the most papers together.
import { comingSoon, el, fmt, slide } from "../util.js";

export const NAME = "dynamic_duos";

const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

function duo(d) {
  return el("li", { class: "duo" },
    el("span", { class: "duo-rank", "aria-hidden": "true" }, `#${d.rank}`),
    el("span", { class: "duo-names" },
      el("span", {}, d.members[0]), el("span", { class: "duo-amp" }, " & "), el("span", {}, d.members[1])),
    el("span", { class: "duo-stats" },
      el("strong", {}, plural(d.papers, "paper", "papers")), " together",
      d.citations ? ` · ${plural(d.citations, "citation", "citations")}` : ""));
}

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status === "unavailable") {
    return slide(NAME, "Better together", title, el("p", { class: "lede" }, data.reason));
  }
  if (data?.status !== "ready") return slide(NAME, "Better together", title, comingSoon(title));
  return slide(NAME, "Better together", title,
    el("p", { class: "lede" },
      `The VALIANT pairs who wrote the most research papers together, out of ${plural(data.multi_member_publications,
        "research paper", "research papers")} with two or more members.`),
    el("ol", { class: "duos" }, ...data.duos.map(duo)),
    el("p", { class: "duos-note" }, data.note));
}
