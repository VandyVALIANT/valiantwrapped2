// The storyline that joins the slides is a year in review: "What did our year sound like?" The question
// opens the story, comes back along the way, and the band is the answer.
// Slides are grouped into chapters. Interactive transition pages (interludes.js, ids "story-...")
// open each new idea; other slides end with a line that leads into the next one. Seven clues (the
// traits the pipeline uses to pick the genre) light up one by one until the band, our
// "fictional music persona" (the name used in last year's VALIANT Wrapped), is revealed.
// Fixed text only; bar heights come from music_personality.json. No AI.
import { el } from "./util.js";

// Slide order, by slide id. `next` leads into the slide listed right after it, so it is only shown
// when that slide is really there. `clues` are trait ids from pipeline/features/music_personality.py,
// placed where the reader meets the number behind them.
const CHAPTERS = [
  { name: "The work", slides: [
    { id: "story-question" },
    { id: "numbers", clues: ["tempo"], next: "What were they all?" },
    { id: "types", next: "And where did they all end up?" },
    { id: "top_journals", clues: ["range"], next: "Then we took the year on the road." },
    { id: "conferences", clues: ["stage"], next: "So what was on the setlist?" },
    { id: "story-songs" },
    { id: "top_subjects", next: "Most of ours blend styles. And anyone could listen in." },
  ] },
  { name: "The buzz", slides: [
    { id: "story-door" },
    { id: "impact", clues: ["openness"], next: "Which papers were the year's biggest hits?" },
    { id: "top_cited", clues: ["buzz"] },
  ] },
  { name: "The people", slides: [
    { id: "story-people" },
    { id: "top_authors", next: "Volume is one measure. Whose papers get cited the most, on average?" },
    { id: "top_cited_authors", next: "Nobody makes a year like this alone. Well, almost nobody." },
    { id: "team-extremes", clues: ["ensemble"] },
    { id: "story-harmony" },
    { id: "teamwork", clues: ["harmony"], next: "Here's who played together this year." },
    { id: "who_works_with_whom" },
  ] },
  { name: "The sound", slides: [
    { id: "story-together" },
    { id: "music_personality", next: "Every band needs a record. This one is our year." },
    { id: "music_personality_album" },
    { id: "story-band" },
  ] },
];
const PLAN = CHAPTERS.flatMap((c) => c.slides.map((s) => ({ ...s, chapter: c.name })));

// Puts the slides in story order; any slide the plan doesn't know keeps its place at the end.
export function orderSlides(slides) {
  const place = (s) => { const i = PLAN.findIndex((p) => p.id === s.id); return i < 0 ? PLAN.length : i; };
  return [...slides].sort((a, b) => place(a) - place(b));
}

function cluesBefore(slides, traits) {
  const seen = new Set();
  return slides.map((s) => {
    const plan = PLAN.find((p) => p.id === s.id);
    const fresh = (plan?.clues || []).filter((id) => traits.has(id) && !seen.has(id));
    fresh.forEach((id) => seen.add(id));
    return { fresh, lit: new Set(seen) };
  });
}

// slides: every slide on the page in order, intro first and thank-you last.
// Returns onSlide(i), which the navigation calls whenever the current slide changes.
export function tellStory(slides, music, year) {
  const traits = new Map((music?.status === "ready" ? music.traits : []).map((t) => [t.id, t]));
  const clues = cluesBefore(slides, traits);
  const order = PLAN.flatMap((p) => p.clues || []).filter((id) => traits.has(id));

  const bars = order.map((id) => el("i", { style: `--h:${Math.max(0.15, traits.get(id).score)}` }));
  const meter = el("div", { class: "clue-meter", "aria-hidden": "true" }, ...bars);
  const label = el("span", { class: "clue-label" });
  const lead = el("a", { class: "story-next", href: "#" });
  const strip = el("div", { class: "story-strip" }, meter, label, lead);

  const clueText = (i) => {
    const names = clues[i].fresh.map((id) => traits.get(id).label.toLowerCase());
    return names.length ? `${names.length > 1 ? "New persona clues" : "New persona clue"}: ${names.join(" + ")}` : "";
  };
  const plans = slides.map((s, i) => {
    const at = PLAN.findIndex((p) => p.id === s.id);
    const follows = at >= 0 && slides[i + 1]
      && slides[i + 1].id === (PLAN[at + 1]?.id ?? "thanks");
    return { chapter: PLAN[at]?.chapter, next: follows ? PLAN[at].next : null };
  });

  slides.forEach((s, i) => {
    const { chapter, next } = plans[i];
    if (chapter) {
      if (plans[i - 1]?.chapter !== chapter) s.dataset.chapterStart = "";
      s.dataset.chapter = chapter;
      s.querySelector(":scope > .eyebrow")?.prepend(el("strong", { class: "accent" }, `${year}: ${chapter}`), " · ");
    } else if (i) s.dataset.chapterStart = "";
    // Stacked layout: the line sits at the end of the slide, where the reader arrives by scrolling.
    // Sideways layout: the same line is in the strip above the buttons (see story.css).
    if (next || clueText(i)) {
      s.append(el("div", { class: "story-foot" },
        clueText(i) ? el("span", { class: "clue-label" }, clueText(i)) : null,
        next ? el("a", { class: "story-next", href: `#${slides[i + 1].id}` }, next) : null));
    }
  });

  const onSlide = (i) => {
    bars.forEach((b, j) => {
      b.classList.toggle("lit", clues[i].lit.has(order[j]));
      b.classList.toggle("fresh", clues[i].fresh.includes(order[j]));
    });
    label.textContent = clueText(i);
    lead.textContent = plans[i].next || "";
    if (plans[i].next) lead.setAttribute("href", `#${slides[i + 1].id}`);
    lead.hidden = !plans[i].next;
  };
  return { strip, onSlide };
}
