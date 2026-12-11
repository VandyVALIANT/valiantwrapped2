// Section for data/dynamic_duos.json. Stub: implemented in its own feature thread.
import { comingSoon, slide } from "../util.js";

export const NAME = "dynamic_duos";

export function render(data) {
  const title = data?.title || NAME;
  if (data?.status !== "ready") return slide(NAME, "Better together", title, comingSoon(title));
  // TODO: render data when the feature is built.
  return slide(NAME, "Better together", title, comingSoon(title));
}
