// Fun facts from facts.json (templated by the pipeline, no AI).
// The biggest-team and single-author facts, side by side on the "Go big or go solo" slide.
import { el, fmt, googleUrl, slide } from "../util.js";

function googleButton(title) {
  return el("a", { class: "button small", href: googleUrl(title), target: "_blank", rel: "noopener",
    "aria-label": `Search Google for ${title}` }, "Google it");
}

function contrastCard(f, kind) {
  return el("div", { class: `contrast-card contrast-${kind}` },
    el("div", { class: "contrast-value" }, fmt(f.value)),
    el("div", { class: "contrast-label" }, f.label),
    ...(f.papers || []).map((p) => el("div", { class: "contrast-paper" },
      el("p", { class: "contrast-sentence" }, p.before || "", el("em", {}, `“${p.title}”`), p.after || ""),
      googleButton(p.title))));
}

function contrastSlide(big, solo, typical) {
  return slide("team-extremes", "Fun fact", "Go big or go solo",
    typical ? el("p", { class: "lede" }, `A typical research paper of ours has ${fmt(typical)} authors. Not these two.`) : null,
    el("div", { class: "contrast" },
      contrastCard(big, "big"),
      el("div", { class: "contrast-vs", "aria-hidden": "true" }, "vs"),
      contrastCard(solo, "solo")),
    el("p", { class: "section-note" }, "The largest and smallest author lists among this year's research papers."));
}

export function render(data, ctx) {
  const byId = Object.fromEntries((data?.facts || []).map((f) => [f.id, f]));
  const big = byId.biggest_team;
  const solo = byId.solo;
  return big?.value != null && solo?.value != null ? [contrastSlide(big, solo, ctx?.summary?.authors_per_paper?.median)] : [];
}
