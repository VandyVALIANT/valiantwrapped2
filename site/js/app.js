// Loads site/data/*.json (versioned by manifest.json) and renders each section in order.
import { el } from "./util.js";
import * as core from "./sections/core.js";
import * as topCited from "./sections/top_cited.js";
import * as topJournals from "./sections/top_journals.js";
import * as topSubjects from "./sections/top_subjects.js";
import * as topAuthors from "./sections/top_authors.js";
import * as musicPersonality from "./sections/music_personality.js";
import * as facts from "./sections/facts.js";
import * as thanks from "./sections/thanks.js";
import { applyInitialLayout, initNav } from "./nav.js";

applyInitialLayout();

// Order of slides after the intro. Each feature module exports NAME and render(data, ctx).
const FEATURES = [topCited, topJournals, topSubjects, topAuthors, musicPersonality];

async function getJson(name, version) {
  const res = await fetch(`data/${name}.json?v=${encodeURIComponent(version)}`);
  if (!res.ok) throw new Error(`${name}.json: HTTP ${res.status}`);
  return res.json();
}

async function main() {
  const story = document.getElementById("story");
  let manifest;
  try {
    manifest = await getJson("manifest", Date.now());
  } catch (err) {
    story.append(el("section", { class: "slide" }, el("p", {}, "Sorry, the data could not be loaded.")));
    console.error(err);
    return;
  }
  const v = manifest.dataset_version;
  const [summary, factData, ...featureData] = await Promise.all([
    getJson("summary", v),
    getJson("facts", v),
    ...FEATURES.map((f) => getJson(f.NAME, v).catch(() => ({ status: "coming_soon", title: f.NAME }))),
  ]);
  const ctx = { manifest, summary };

  document.getElementById("intro-year").textContent = summary.year;
  document.title = `VALIANT Wrapped ${summary.year}`;

  // "Go big or go solo" sets up the teamwork slides, so it goes right before "Better together"
  // (or after the features when that slide isn't there).
  const featureSlides = FEATURES.flatMap((f, i) => f.render(featureData[i], ctx)).filter(Boolean);
  const teamworkAt = featureSlides.findIndex((s) => s.id === "teamwork");
  featureSlides.splice(teamworkAt < 0 ? featureSlides.length : teamworkAt, 0, ...facts.render(factData, ctx));

  const slides = [
    ...core.render(summary, ctx),
    ...featureSlides,
    // The thank-you closes the story; "About these numbers" is a collapsible section inside it.
    thanks.render(summary, manifest, Object.fromEntries(FEATURES.map((f, i) => [f.NAME, featureData[i]]))),
  ];
  story.append(...slides.filter(Boolean));
  core.drawCharts(summary);
  initNav(story);
}

main();
