// A hidden panel for testing sound and touch on a real phone. It opens with ?check in the address and
// nothing is sent anywhere: the visitor reads it or takes a screenshot.
import { el } from "./util.js";
import { readings } from "./interludes.js";

export function start() {
  const out = el("pre", { style: "margin:.3rem 0 0;font:11px/1.35 ui-monospace,monospace;white-space:pre-wrap" });
  const css = "font:600 14px system-ui;min-height:40px;margin-right:.4rem;padding:0 .8rem";
  const a = el("button", { type: "button", style: css }, "Sound A");
  const b = el("button", { type: "button", style: css }, "Sound B");
  const panel = el("div", { style: "position:fixed;top:0;left:0;right:0;z-index:99;padding:.4rem .6rem;background:#000d;color:#fff;border-bottom:1px solid #cfaf72" }, a, b, out);
  document.body.append(panel);

  const t0 = performance.now();
  const log = [];
  const note = (text) => { log.push(`${((performance.now() - t0) / 1000).toFixed(1)} ${text}`); if (log.length > 9) log.shift(); };
  window.addEventListener("error", (e) => note(`ERROR ${e.message}`));
  window.addEventListener("unhandledrejection", (e) => note(`ERROR ${e.reason}`));

  // Sound A: the plainest browser-made note, with none of the site's sound code.
  let ctx = null;
  a.addEventListener("click", () => {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const play = () => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.3;
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
      note(`A ${ctx.state} ${ctx.currentTime.toFixed(1)}`);
    };
    if (ctx.state === "running") play(); else ctx.resume().then(play, (e) => note(`A ${e.name}`));
  });

  // Sound B: the same kind of note as a sound file, played the way the album songs are.
  const file = new Audio(tone());
  b.addEventListener("click", () => {
    file.currentTime = 0;
    file.play().then(() => note("B playing"), (e) => note(`B ${e.name}`));
  });

  // Touches on the picture.
  let drag = null;
  let last = "";
  const onStage = (e) => e.target.closest?.(".story-stage");
  const each = (type, f) => document.addEventListener(type, (e) => { if (onStage(e)) f(e); }, { capture: true, passive: true });
  const finish = (how) => (e) => {
    if (!drag) return;
    const ms = Math.round(e.timeStamp - drag.at);
    last = `${how} ${ms}ms, ${drag.moves} moves, last ${Math.round(e.timeStamp - drag.moved)}ms before, ${readings().frames - drag.frames} frames, fingers ${drag.fingers}, locked ${drag.locked}`;
    note(last);
    drag = null;
  };
  each("touchstart", (e) => {
    drag = { at: e.timeStamp, moved: e.timeStamp, moves: 0, frames: readings().frames, fingers: e.touches.length, locked: e.cancelable };
  });
  each("touchmove", (e) => { if (drag) { drag.moves++; drag.moved = e.timeStamp; drag.fingers = Math.max(drag.fingers, e.touches.length); } });
  each("touchend", finish("lift"));
  each("touchcancel", finish("CANCEL"));

  let before = "";
  setInterval(() => {
    const r = readings();
    const now = `site sound ${r.soundOn ? "on" : "off"}, ${r.state ?? "none"}, keeper ${r.keeper}`;
    if (now !== before) { note(now); before = now; }
    const os = navigator.userAgent.match(/OS (\d+_\d+)|Version\/[\d.]+|CriOS\/[\d.]+/g)?.join(" ") ?? "";
    out.textContent = `${os} | session ${navigator.audioSession?.type ?? "none"}\n${now}, clock ${(r.time ?? 0).toFixed(1)}\nnotes asked ${r.asked}, played ${r.played}, frames ${r.frames}\n${log.join("\n")}`;
  }, 200);
}

function tone() {
  const rate = 22050;
  const n = Math.round(rate * 0.5);
  const v = new DataView(new ArrayBuffer(44 + n * 2));
  const word = (at, str) => [...str].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); word(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, 12000 * Math.sin((2 * Math.PI * 440 * i) / rate) * (1 - i / n), true);
  return URL.createObjectURL(new Blob([v], { type: "audio/wav" }));
}
