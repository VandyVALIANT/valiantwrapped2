// Small helpers shared by every section.

export const fmt = (n) => Number(n).toLocaleString("en-US");
export const pct = (x) => `${Math.round(x * 100)}%`;

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function slide(id, eyebrow, title, ...content) {
  return el("section", { class: "slide", id },
    eyebrow ? el("p", { class: "eyebrow" }, eyebrow) : null,
    el("h2", {}, title),
    ...content);
}

export function comingSoon(title) {
  return el("div", { class: "coming-soon" }, el("strong", {}, title), " is coming soon.");
}

// Google search link for a paper title, same as the original VALIANT Wrapped.
export const googleUrl = (title) => `https://www.google.com/search?q=${encodeURIComponent(title)}`;
