// Fun facts from facts.json (templated by the pipeline, no AI).
// The biggest-team and single-author facts get their own side-by-side slide for contrast;
// the rest are listed on the "Did you know?" slide.
import { el, fmt, googleUrl, slide } from "../util.js";

const CONTRAST = ["biggest_team", "solo"];

function googleButton(title) {
  return el("a", { class: "button small", href: googleUrl(title), target: "_blank", rel: "noopener",
    "aria-label": `Search Google for ${title}` }, "Google it");
}

function paperLink(p) {
  return el("span", { class: "fact-paper" }, el("em", {}, p.title), " ", googleButton(p.title));
}

function contrastCard(f, kind) {
  return el("div", { class: `contrast-card contrast-${kind}` },
    el("div", { class: "contrast-value" }, fmt(f.value)),
    el("div", { class: "contrast-label" }, f.label),
    f.detail ? el("p", { class: "contrast-detail" }, f.detail) : null,
    ...(f.papers || []).map((p) => el("div", { class: "contrast-paper" },
      el("p", { class: "contrast-title" }, p.title),
      p.detail ? el("p", { class: "contrast-detail" }, p.detail) : null,
      googleButton(p.title))));
}

function contrastSlide(big, solo) {
  return slide("team-extremes", "Fun fact", "Go big or go solo",
    el("div", { class: "contrast" },
      contrastCard(big, "big"),
      el("div", { class: "contrast-vs", "aria-hidden": "true" }, "vs"),
      contrastCard(solo, "solo")),
    el("p", { class: "section-note" }, "The largest and smallest author lists among this year's research papers."));
}

export function render(data) {
  const all = data?.facts || [];
  const byId = Object.fromEntries(all.map((f) => [f.id, f]));
  const big = byId.biggest_team;
  const solo = byId.solo;
  const paired = big?.value != null && solo?.value != null;
  const rest = paired ? all.filter((f) => !CONTRAST.includes(f.id)) : all;
  const out = [];
  if (paired) out.push(contrastSlide(big, solo));
  if (rest.length) {
    out.push(slide("facts", "Did you know?", "Fun facts",
      el("ul", { class: "facts" }, ...rest.map((f) => el("li", {}, f.text, ...(f.papers || []).map(paperLink))))));
  }
  return out;
}
