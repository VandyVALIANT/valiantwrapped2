// Anonymous visit counts with GoatCounter (no cookies, no visitor profiles). Nothing is sent until
// SITE_CODE is set (empty turns it off): it is the first part of the dashboard address, https://<code>.goatcounter.com.
// vendor/count.js is GoatCounter's own script, unmodified; it skips localhost, so previews don't count.
//
// Besides the visit itself, a few milestones are sent as events, each at most once per page load:
// "started", "reached-band", "played-song", "reached-end", "downloaded-card-<id>", "shared-card-<id>".
// To leave your own visits out, open the site once with #toggle-goatcounter in that browser.
const SITE_CODE = "valiant";

export const enabled = Boolean(SITE_CODE);

const DWELL_MS = 1000; // jumping along the progress bar scrolls past slides; those don't count
const MILESTONES = {
  "story-question": ["started", "Started the story"],
  music_personality: ["reached-band", "Reached the band reveal"],
  thanks: ["reached-end", "Reached the thank-you slide"],
};
const sent = new Set();
let ready = Promise.resolve(false);
let dwell;

export function initStats() {
  if (!enabled) return;
  // One path for the whole site: the query (such as ?utm_campaign=...) is sent separately.
  window.goatcounter = { endpoint: `https://${SITE_CODE}.goatcounter.com/count`, path: location.pathname };
  ready = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = new URL("./vendor/count.js", import.meta.url).href;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false); // an ad blocker, for example; the site works the same
    document.head.append(script);
  });
  return ready;
}

export async function countEvent(name, title) {
  if (!enabled || sent.has(name)) return;
  sent.add(name);
  if (!(await ready)) return;
  try { window.goatcounter.count({ path: name, title, event: true }); } catch { /* never break the page */ }
}

// Called with the slide on screen each time it changes.
export function slideShown(id) {
  clearTimeout(dwell);
  const milestone = MILESTONES[id];
  if (milestone) dwell = setTimeout(() => countEvent(...milestone), DWELL_MS);
}
