// Section for data/top_subjects.json. Stub: implemented in its own feature thread.
import { comingSoon, slide } from "../util.js";

export const NAME = "top_subjects";

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status !== "ready") return slide(NAME, "What we studied", title, comingSoon(title));
  // TODO: render data when the feature is built.
  return slide(NAME, "What we studied", title, comingSoon(title));
}
