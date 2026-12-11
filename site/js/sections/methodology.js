// Last slide: data freshness and how the numbers were counted.
import { el, fmt } from "../util.js";

export function render(manifest, summary) {
  const exported = manifest.source.export_date || "unknown date";
  const updated = new Date(manifest.generated_at).toLocaleDateString("en-US", { dateStyle: "long" });
  return [
    el("h2", {}, "About these numbers"),
    el("p", {}, `Source: Scopus export of ${summary.year} publications by VALIANT members (exported ${exported}). `,
      `Data last refreshed ${updated}.`),
    el("p", {}, `Each paper is counted once, even when several VALIANT members wrote it. `,
      `Duplicates are removed by Scopus EID and DOI. Citation counts are Scopus counts at export time. `,
      `${fmt(summary.publications)} unique publications are included.`),
    el("p", {}, `Dataset version ${manifest.dataset_version}.`),
  ];
}
