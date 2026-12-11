// Section for data/top_journals.json: top journals by 2026 paper count, conference venues alongside.
import { comingSoon, el, fmt, googleUrl, pct, slide } from "../util.js";

export const NAME = "top_journals";

const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
// One decimal under 10% so close journals (3.8% vs 3.2%) don't all read "3%".
const sharePct = (x) => (x < 0.1 ? `${(x * 100).toFixed(1)}%` : pct(x));

function venueList(block, kind) {
  const max = Math.max(...block.items.map((v) => v.papers), 1);
  return el("ol", { class: "venues" },
    block.items.map((v) => el("li", {},
      el("span", { class: "venue-rank", "aria-hidden": "true" }, v.rank),
      el("div", { class: "venue-body" },
        el("div", { class: "venue-head" },
          el("strong", { class: "venue-name" }, v.name),
          el("a", { class: "button small", href: googleUrl(v.name), target: "_blank", rel: "noopener",
            "aria-label": `Search Google for ${v.name}` }, "Google it")),
        el("div", { class: "venue-bar", role: "presentation" },
          el("span", { style: `width:${Math.max(4, (v.papers / max) * 100)}%` })),
        el("p", { class: "venue-meta" },
          plural(v.papers, "paper", "papers"),
          v.citations ? ` · ${plural(v.citations, "citation", "citations")} so far` : "")),
      // Share of our journal (or conference) papers, shown big on the right.
      el("div", { class: "venue-share" },
        el("span", { class: "value" }, sharePct(v.share)),
        el("span", { class: "label" }, `of our ${kind} papers`)))));
}

function tieNote(block, kind) {
  if (!block.tied_beyond) return null;
  const last = block.items[block.items.length - 1];
  return el("p", { class: "venue-note" },
    `${plural(block.tied_beyond, `other ${kind} also`, `other ${kind}s also`)} had ${plural(last.papers, "paper", "papers")}.`);
}

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status === "unavailable") {
    return slide(NAME, "Where we published", title, el("p", { class: "lede" }, data.reason));
  }
  if (data?.status !== "ready") return slide(NAME, "Where we published", title, comingSoon(title));

  const j = data.journals;
  const content = [
    el("p", { class: "lede" },
      `Our ${fmt(j.papers)} journal papers appeared in ${plural(j.distinct, "journal", "different journals")}. These carried the most.`),
    venueList(j, "journal"),
    tieNote(j, "journal"),
  ];
  const c = data.conferences;
  if (c && c.items.length) {
    content.push(
      el("h3", { class: "venue-subhead" }, "Top conference venues"),
      el("p", { class: "venue-note" },
        `Plus ${plural(c.papers, "conference paper", "conference papers")} across ${plural(c.distinct, "venue", "venues")}.`),
      venueList(c, "conference"),
      tieNote(c, "venue"));
  }
  content.push(el("p", { class: "venue-note" }, data.note));
  return slide(NAME, "Where we published", title, ...content);
}
