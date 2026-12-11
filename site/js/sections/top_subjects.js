// Section for data/top_subjects.json: ranked subject areas as labelled bars.
import { comingSoon, el, fmt, pct, slide } from "../util.js";

export const NAME = "top_subjects";

const EYEBROW = "What we studied";

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status === "unavailable") {
    return slide(NAME, EYEBROW, title, el("p", { class: "lede" }, data.reason || "Not available for this export."));
  }
  if (data?.status !== "ready" || !data.items?.length) return slide(NAME, EYEBROW, title, comingSoon(title));

  const max = Math.max(...data.items.map((d) => d.count));
  const total = data.denominator?.publications;
  const rows = data.items.map((d, i) =>
    el("li", { class: "subject" },
      el("span", { class: "subject-rank" }, String(i + 1)),
      el("span", { class: "subject-name" }, d.name),
      el("span", { class: "subject-bar", "aria-hidden": "true" },
        el("span", { style: `width:${Math.max(4, (d.count / max) * 100)}%` })),
      el("span", { class: "subject-count" },
        `${fmt(d.count)} papers`, total ? el("small", {}, ` ${pct(d.share)}`) : null)));

  return slide(NAME, EYEBROW, title,
    el("ol", { class: "subjects" }, ...rows),
    data.note ? el("p", { class: "section-note" }, data.note) : null);
}
