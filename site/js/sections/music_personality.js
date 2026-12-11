// Section for data/music_personality.json. Stub: implemented in its own feature thread.
import { comingSoon, slide } from "../util.js";

export const NAME = "music_personality";

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status !== "ready") return slide(NAME, "If VALIANT were a band", title, comingSoon(title));
  // TODO: render data when the feature is built.
  return slide(NAME, "If VALIANT were a band", title, comingSoon(title));
}
