// Closing slide: a thank-you to everyone behind the year, with "About these numbers"
// (methodology.js) folded underneath as a collapsible section. Numbers come from summary.json.
import { el } from "../util.js";
import * as methodology from "./methodology.js";
import { renderShare } from "../share_card.js";

// sections: feature JSON keyed by NAME, for the shareable summary card.
export function render(s, manifest, sections = {}) {
  const next = Number(s.year) + 1;
  return el("section", { class: "slide thanks", id: "thanks" },
    el("img", { class: "thanks-logo", src: "img/valiant-logo.png", alt: "VALIANT logo", width: "220", height: "213" }),
    el("p", { class: "eyebrow" }, `That's what our ${s.year} sounded like`),
    el("h2", { class: "thanks-title" }, "Thank ", el("span", { class: "accent" }, "you"), "."),
    el("p", { class: "thanks-lede" },
      `To every researcher, student, collaborator and staff member who made ${s.year} such a great year for ${s.center_name}: thank you.`),
    // No numbers here: the paper total has its own slide (each stat appears once), and the
    // roster only covers members who shared a Scopus ID, far fewer than everyone in the center.
    el("p", { class: "thanks-body" },
      `365 days of hard work, late nights, whiteboard sessions and coffees in between. `
        + `None of it happens without you.`),
    el("p", { class: "thanks-sign" }, `That's a wrap on ${s.year}. Here's to an even bigger ${next}.`),
    renderShare(s, sections),
    manifest
      ? el("details", { class: "thanks-about methodology", id: "methodology" },
          el("summary", {}, "About these numbers"),
          // Drop methodology's own "About these numbers" heading: the summary line already says it.
          ...methodology.render(manifest, s).slice(1))
      : null);
}
