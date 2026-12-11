// Fun facts from facts.json (templated by the pipeline, no AI).
import { el, googleUrl, slide } from "../util.js";

function paperLink(p) {
  return el("span", { class: "fact-paper" },
    el("em", {}, p.title), " ",
    el("a", { class: "button small", href: googleUrl(p.title), target: "_blank", rel: "noopener",
      "aria-label": `Search Google for ${p.title}` }, "Google it"));
}

export function render(data) {
  if (!data?.facts?.length) return null;
  return slide("facts", "Did you know?", "Fun facts",
    el("ul", { class: "facts" }, ...data.facts.map((f) =>
      el("li", {}, f.text, ...(f.papers || []).map(paperLink)))));
}
