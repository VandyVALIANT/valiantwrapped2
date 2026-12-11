// Fun facts from facts.json (templated by the pipeline, no AI).
import { el, slide } from "../util.js";

export function render(data) {
  if (!data?.facts?.length) return null;
  return slide("facts", "Did you know?", "Fun facts",
    el("ul", { class: "facts" }, ...data.facts.map((f) => el("li", {}, f.text))));
}
