// The storyline that joins the slides: "What would our year sound like as a band?"
// Slides are grouped into chapters, most end with a line that leads into the next one, and seven
// clues (the traits the pipeline uses to pick the genre) light up one by one until the band is
// revealed. Fixed text only; bar heights come from music_personality.json. No AI.
import { el } from "./util.js";

// Slide order, by slide id. `next` leads into the slide listed right after it, so it is only shown
// when that slide is really there. `clues` are trait ids from pipeline/features/music_personality.py,
// placed where the reader meets the number behind them.
const CHAPTERS = [
  { name: "The work", slides: [
    { id: "numbers", clues: ["tempo"], next: "So what was all that work about?" },
    { id: "top_subjects", next: "Ideas like these need somewhere to go. Where did they land?" },
    { id: "top_journals", clues: ["range", "stage"], next: "That's a lot of stages. Was anyone listening?" },
  ] },
  { name: "The buzz", slides: [
    { id: "impact", clues: ["openness"], next: "Which papers got people talking?" },
    { id: "top_cited", clues: ["buzz"], next: "Now meet our people. Who published the most?" },
  ] },
  { name: "The people", slides: [
    { id: "top_authors", next: "Volume is one measure. Whose work got cited the most?" },
    { id: "top_cited_authors", next: "Nobody does this alone. Well, almost nobody." },
    { id: "team-extremes", clues: ["ensemble"], next: "So how often do we team up with each other?" },
    { id: "teamwork", clues: ["harmony"], next: "And who teams up with whom?" },
    { id: "who_works_with_whom", next: "That's every clue. So what does our year sound like?" },
  ] },
  { name: "The sound", slides: [
    { id: "music_personality", next: "Every band needs a record." },
    { id: "music_personality_album", next: "And every record ends with its thank-yous." },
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
export function tellStory(slides, music) {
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
    return names.length ? `${names.length > 1 ? "New clues" : "New clue"}: ${names.join(" + ")}` : "";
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
      s.querySelector(":scope > .eyebrow")?.prepend(el("strong", { class: "accent" }, chapter), " · ");
    } else if (i) s.dataset.chapterStart = "";
    // Stacked layout: the line sits at the end of the slide, where the reader arrives by scrolling.
    // Sideways layout: the same line is in the strip above the buttons (see story.css).
    if (next) {
      s.append(el("div", { class: "story-foot" },
        clueText(i) ? el("span", { class: "clue-label" }, clueText(i)) : null,
        el("a", { class: "story-next", href: `#${slides[i + 1].id}` }, next)));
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
