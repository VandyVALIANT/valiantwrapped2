// Top cited papers from data/top_cited.json, each with a "Google it" button.
import { comingSoon, el, fmt, googleUrl, slide } from "../util.js";

export const NAME = "top_cited";

function paperCard(p) {
  const meta = [p.source_title, p.document_type].filter(Boolean).join(" · ");
  const members = p.member_count > 1 ? `${p.member_count} VALIANT members` : null;
  const doiUrl = p.doi ? `https://doi.org/${p.doi}` : null;
  return el("li", { class: "paper" },
    el("div", { class: "paper-rank", "aria-label": `Rank ${p.rank}` }, `#${p.rank}`),
    el("div", { class: "paper-body" },
      el("h3", { class: "paper-title" }, p.title),
      p.authors ? el("p", { class: "paper-authors" }, p.authors) : null,
      meta ? el("p", { class: "paper-meta" }, meta) : null,
      el("div", { class: "paper-actions" },
        el("a", { class: "button", href: googleUrl(p.title), target: "_blank", rel: "noopener",
          "aria-label": `Search Google for ${p.title}` }, "Google it"),
        doiUrl ? el("a", { class: "paper-doi", href: doiUrl, target: "_blank", rel: "noopener" }, "DOI") : null,
        members ? el("span", { class: "paper-members" }, members) : null)),
    el("div", { class: "paper-cites" },
      el("div", { class: "value" }, fmt(p.cited_by)),
      el("div", { class: "label" }, p.cited_by === 1 ? "citation" : "citations")));
}

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status === "unavailable") {
    return slide(NAME, "Most cited", title, el("p", { class: "lede" }, data.reason));
  }
  if (data?.status !== "ready") return slide(NAME, "Most cited", title, comingSoon(title));
  if (!data.papers.length) {
    return slide(NAME, "Most cited", title,
      el("p", { class: "lede" }, "None of this year's papers have been cited yet. Check back soon!"));
  }
  const heading = data.papers.length < 5 ? `Our ${data.papers.length} most cited papers` : title;
  const tie = data.tied_beyond_cutoff
    ? ` ${data.tied_beyond_cutoff} more ${data.tied_beyond_cutoff === 1 ? "paper is" : "papers are"} tied with the last one listed.`
    : "";
  return slide(NAME, "Most cited", heading,
    el("ol", { class: "papers" }, ...data.papers.map(paperCard)),
    el("p", { class: "papers-note" },
      `Out of ${fmt(data.denominator)} research papers, ${fmt(data.cited_publications)} have been cited so far. `,
      `Scopus citation counts at export time.${tie}`));
}
