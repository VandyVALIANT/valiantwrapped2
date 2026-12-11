// Section for data/top_journals.json. Stub: implemented in its own feature thread.
import { comingSoon, slide } from "../util.js";

export const NAME = "top_journals";

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status !== "ready") return slide(NAME, "Where we published", title, comingSoon(title));
  // TODO: render data when the feature is built.
  return slide(NAME, "Where we published", title, comingSoon(title));
}
