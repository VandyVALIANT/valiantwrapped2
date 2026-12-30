// "About these numbers" (shown collapsible on the thank-you slide): data freshness and how the numbers were counted, including which
// document types each section counts (summary.counting_rules, written by the pipeline).
import { el, fmt } from "../util.js";
import { enabled as countsVisits } from "../stats.js";

export function render(manifest, summary) {
  const exported = manifest.source.export_date || "unknown date";
  const updated = new Date(manifest.generated_at).toLocaleDateString("en-US", { dateStyle: "long" });
  const rules = summary.counting_rules || [];
  const pace = summary.pace;
  return [
    el("h2", {}, "About these numbers"),
    el("p", {}, `Source: Scopus export of ${summary.year} publications by VALIANT members (exported ${exported}). `,
      `Data last refreshed ${updated}.`),
    el("p", {}, `Each paper is counted once, even when several VALIANT members wrote it. `,
      `Duplicates are removed by Scopus EID and DOI, and errata and retractions are left out. `,
      `Citation counts are Scopus counts at export time.`),
    summary.members
      ? el("p", {}, `Members: VALIANT has more members than this site counts. Papers come from the `,
          `${fmt(summary.members.with_scopus_id)} members whose Scopus author ID was available, and authors are `,
          `matched to members by Scopus author ID only. ORCID was not used, so members without a Scopus ID `,
          `and their papers are not included.`)
      : null,
    rules.length ? el("h3", {}, "Which papers count where") : null,
    rules.length
      ? el("ul", { class: "rules" }, ...rules.map((r) =>
          el("li", {}, el("strong", {}, `${r.section}: `), r.counts, r.n == null ? "." : `, ${fmt(r.n)} in all.`)))
      : null,
    pace
      ? el("p", {}, `Weekly pace: all ${fmt(summary.publications)} items divided by ${pace.weeks} weeks, `,
          pace.weeks < 52 ? `January 1 to the export date, because the year isn't over yet. ` : `the whole year. `,
          `Scopus lists a year but no month for each paper, so this is an average, not a count by week.`)
      : null,
    countsVisits
      ? el("p", {}, `Visits to this site are counted with GoatCounter, along with a few actions such as playing a song `,
          `or downloading a card. It uses no cookies and does not store IP addresses.`)
      : null,
    el("p", {}, `Dataset version ${manifest.dataset_version}.`),
  ];
}
