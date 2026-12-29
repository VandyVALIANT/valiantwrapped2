// Interactive transition pages between the data slides (see story.js for where each one goes).
// They carry the story, not the numbers: every stat still appears once, on its own slide. Nothing
// here has to be played with to move on. Each page says what to do in one line (its cue), above the
// buttons. Drawn on canvas; motion stops off screen and is reduced
// when the visitor asks for that. Sounds are synthesised in the browser and off until switched on.
import { el } from "./util.js";

const GOLD = "#cfaf72";
const INK = "#f5f2ea";
const DIM = "#4a463f";
const THEME_COLORS = ["#d28e05", "#338ced", "#e76624", "#9887ef", "#00a888"]; // same as top_subjects.js
const STILL = window.matchMedia("(prefers-reduced-motion: reduce)");
// Same scatter on every visit, with no visible pattern.
const rand = (i) => {
  let x = Math.imul(i + 1, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
const clamp = (x) => Math.max(0, Math.min(1, x));
const TOUCH = window.matchMedia("(pointer: coarse)").matches;
const TAP = TOUCH ? "Tap" : "Click";

// ---- sound: soft plucks on a pentatonic scale ----

let audio = null;
let output = null; // where every pluck goes: a limiter, so fast strokes can be loud without crackling
let stuck = false;
let seen = null; // the audio clock at the last tap, to notice when an iPhone has quietly stopped it
let soundOn = false;
const LOUD = TOUCH ? 0.32 : 0.14; // phone speakers are small

// iPhones let the speaker go to sleep between plucks, and then a pluck makes no sound even though the
// browser says it is running. A silent track on a loop keeps the speaker awake while sound is on.
const keeper = TOUCH ? new Audio(silence()) : null;
if (keeper) {
  keeper.loop = true;
  // Step aside for the album's songs, and when the visitor leaves the page.
  document.addEventListener("songplay", () => keeper.pause()); // sent by player.js
  document.addEventListener("visibilitychange", () => { if (document.hidden) keeper.pause(); });
}
function silence() {
  const n = 8000; // one second, 8-bit mono, where 128 is silence
  const v = new DataView(new ArrayBuffer(44 + n));
  const word = (at, str) => [...str].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF"); v.setUint32(4, 36 + n, true); word(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, n, true); v.setUint32(28, n, true);
  v.setUint16(32, 1, true); v.setUint16(34, 8, true); word(36, "data"); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([v], { type: "audio/wav" }));
}

// Browsers only start sound inside a tap or click, so this runs from those. iPhones also stop it when
// the phone locks or another app plays, so it runs again on every later tap while sound is on.
function wake() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return Promise.resolve();
  // Without this, an iPhone with its silent switch on mutes the plucks (iOS 17 and later).
  // Setting it afresh each time also wakes a sleeping speaker.
  if (navigator.audioSession) {
    navigator.audioSession.type = "auto";
    navigator.audioSession.type = "playback";
  }
  if (keeper?.paused) keeper.play().catch(() => {});
  if (!audio || stuck) {
    audio?.close().catch(() => {});
    stuck = false;
    audio = new Ctx();
    output = audio.createDynamicsCompressor();
    output.connect(audio.destination);
    // An inaudible source that never ends, so the browser has no reason to stop between plucks.
    const hum = audio.createConstantSource();
    const mute = audio.createGain();
    mute.gain.value = 0;
    hum.connect(mute).connect(output);
    hum.start();
  }
  const mine = audio;
  setTimeout(() => { if (soundOn && audio === mine) stuck = mine.state !== "running"; }, 500);
  return mine.resume().catch(() => {});
}
for (const type of ["touchend", "click"]) {
  document.addEventListener(type, (e) => {
    if (!soundOn || !audio || !e.target.closest?.(".interlude")) return;
    const now = performance.now();
    // Says it is running, but its clock hasn't moved: start afresh.
    if (seen?.audio === audio && now - seen.now > 600) {
      stuck ||= audio.state === "running" && audio.currentTime - seen.time < 0.1;
      seen = null;
    }
    if (stuck || keeper?.paused || audio.state !== "running") wake();
    if (!seen) seen = { audio, now, time: audio.currentTime };
  }, { capture: true, passive: true });
}
// Readings for the phone check (check.js): notes asked for, notes played, frames drawn.
let asked = 0;
let played = 0;
let frames = 0;
export const readings = () => ({ soundOn, state: audio?.state, time: audio?.currentTime, keeper: keeper && !keeper.paused, asked, played, frames });
const soundButtons = [];
const NOTES = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];

function pluck(step, delay = 0) {
  if (soundOn) asked++;
  if (!soundOn || audio?.state !== "running") return;
  played++;
  const t = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.value = NOTES[((step % NOTES.length) + NOTES.length) % NOTES.length];
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(LOUD, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  osc.connect(gain).connect(output);
  osc.start(t);
  osc.stop(t + 1);
}
// Strums answer a tap, so on a phone they wake the sound first, exactly as the sound button does.
function strum(...steps) {
  if (!soundOn) return;
  const play = () => steps.forEach((s, i) => pluck(s, i * 0.07));
  if (!TOUCH && audio?.state === "running") play(); else wake().then(play);
}

function soundButton() {
  const b = el("button", { class: "story-sound", type: "button" });
  const label = () => {
    b.textContent = soundOn ? "♪ Turn sound off" : "♪ Turn sound on";
    b.classList.toggle("on", soundOn);
  };
  soundButtons.push(label);
  label();
  b.addEventListener("click", () => {
    soundOn = !soundOn;
    soundButtons.forEach((f) => f());
    if (soundOn) strum(0, 2, 5);
    else {
      keeper?.pause();
      if (navigator.audioSession) navigator.audioSession.type = "auto";
    }
  });
  return b;
}

// ---- the page and its animated stage ----

// The hand that shows how a page is played with: an arrow for a mouse, a fingertip for touch.
const ARROW = new Path2D("M0 0 L0 22 L5.5 17 L9.5 26 L13.5 24.2 L9.6 15.5 L17 15.5 Z");
function ghost(g, x, y, alpha) {
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.lineWidth = 2;
  if (TOUCH) {
    g.beginPath(); g.arc(0, 0, 20, 0, 7);
    g.fillStyle = "rgba(245, 242, 234, .35)"; g.fill();
    g.strokeStyle = INK; g.stroke();
  } else {
    g.scale(1.3, 1.3);
    g.fillStyle = INK; g.fill(ARROW);
    g.strokeStyle = "#0d0d0d"; g.stroke(ARROW);
  }
  g.restore();
}

// draw(g, {w, h, t, dt, pointer, still}) runs every frame while the page is on screen.
// cue is the one-line instruction above the buttons. section.cue(text) changes it; section.cue(null)
// hides it once the visitor has got the idea. demo(t, w, h) -> [x, y] moves a ghost pointer that
// shows what to do, until the visitor's own pointer takes over. Moving over the stage plays notes;
// voices() says how many at once.
function interlude(id, title, text, controls, draw, { cue, demo, voices, onClick } = {}) {
  const canvas = el("canvas", { "aria-hidden": "true" });
  const stage = el("div", { class: "story-stage" }, canvas);
  const hint = el("p", { class: "story-cue" }, el("span", {}, cue));
  const section = el("section", { class: "slide interlude", id },
    el("h2", {}, title), text, stage, hint, el("div", { class: "story-controls" }, ...controls));
  section.cue = (line) => {
    hint.classList.toggle("done", !line);
    if (line) hint.firstChild.textContent = line;
  };

  const g = canvas.getContext("2d");
  const pointer = { x: -999, y: -999, on: false };
  let w = 0;
  let h = 0;
  let frame = 0;
  let last = 0;
  let clock = 0;

  let column = -1; // which of 24 strips the pointer is over; each has its own note
  let travelled = 0; // how far the visitor's own pointer has moved over the stage

  const paint = (dt) => {
    frames++;
    clock += dt;
    g.clearRect(0, 0, w, h);
    const guide = demo && !STILL.matches && !pointer.on && travelled < 150 && clock > 1.2;
    const at = guide ? demo(clock - 1.2, w, h) : null;
    draw(g, { w, h, t: clock, dt, pointer: at ? { x: at[0], y: at[1], on: true } : pointer, still: STILL.matches });
    if (at) ghost(g, at[0], at[1], Math.min(1, clock - 1.2));
    g.globalAlpha = 1;
  };
  const loop = (now) => {
    paint(Math.min(0.05, (now - last) / 1000));
    last = now;
    frame = requestAnimationFrame(loop);
  };
  const size = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = stage.clientWidth;
    h = stage.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (w && STILL.matches) section.refresh();
  };
  // Without motion, jump straight to where everything would settle.
  section.refresh = () => { if (STILL.matches && w) { clock = 0; paint(10); } };
  new ResizeObserver(size).observe(stage);
  new IntersectionObserver((entries) => {
    const e = entries.at(-1); // several can arrive at once, and only the last one is current
    cancelAnimationFrame(frame);
    if (!e.isIntersecting) return;
    if (STILL.matches) { section.refresh(); return; }
    last = performance.now();
    frame = requestAnimationFrame(loop);
  }, { threshold: 0.15 }).observe(stage);

  const move = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (pointer.on) travelled += Math.hypot(x - pointer.x, y - pointer.y);
    if (demo && travelled >= 150) section.cue(null);
    pointer.x = x;
    pointer.y = y;
    pointer.on = true;
    const c = Math.floor((x / w) * 24);
    if (c !== column) {
      column = c;
      for (let v = 0; v < (voices?.() ?? 1); v++) pluck(Math.abs(((c + 9) % 18) - 9) + v * 2);
    }
    section.refresh();
  };
  // Fingers are followed through touch events (see fingers), everything else through pointer events.
  const notTouch = (f) => (e) => { if (e.pointerType !== "touch") f(e); };
  stage.addEventListener("pointermove", notTouch(move));
  stage.addEventListener("pointerdown", notTouch(move));
  if (onClick) stage.addEventListener("click", onClick); // a click, so swiping past doesn't count
  const leave = () => { pointer.on = false; pointer.x = pointer.y = -999; section.refresh(); };
  stage.addEventListener("pointerleave", notTouch(leave));
  stage.addEventListener("pointercancel", notTouch(leave));
  fingers(stage, section, { move, leave, tap: onClick, flick: demo ? 0.35 : 0.15 });
  return section;
}

// On a phone, a finger on the stage would scroll the story and end the stroke. So the stage claims the
// touch from the start and follows it, and a flick up or down (faster than `flick` pixels a
// millisecond) still moves the page. Claiming it also cancels the click, so a tap is passed on here.
function fingers(stage, section, { move, leave, tap, flick }) {
  let from = null;
  stage.addEventListener("touchstart", (e) => {
    if (e.touches.length > 1) { from = null; leave(); return; } // two fingers zoom as usual
    if (e.cancelable) e.preventDefault();
    const t = e.touches[0];
    from = { x: t.clientX, y: t.clientY, at: e.timeStamp };
    move(t);
  }, { passive: false });
  stage.addEventListener("touchmove", (e) => {
    if (!from || e.touches.length > 1) return;
    if (e.cancelable) e.preventDefault();
    move(e.touches[0]);
  }, { passive: false });
  stage.addEventListener("touchcancel", () => { from = null; leave(); });
  stage.addEventListener("touchend", (e) => {
    leave();
    if (!from) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - from.x;
    const dy = t.clientY - from.y;
    const quick = Math.abs(dy) / (e.timeStamp - from.at) > flick;
    from = null;
    if (Math.hypot(dx, dy) < 10) { tap?.(); return; }
    if (!quick || Math.abs(dy) < 50 || Math.abs(dy) < 1.5 * Math.abs(dx)) return;
    if (document.documentElement.dataset.layout === "vertical") {
      const pages = [...section.parentElement.querySelectorAll(":scope > .slide")];
      pages[pages.indexOf(section) + (dy < 0 ? 1 : -1)]?.scrollIntoView({ behavior: STILL.matches ? "auto" : "smooth" });
    } else section.scrollBy({ top: -2 * dy, behavior: "smooth" });
  }, { passive: true });
}

// One dot per paper. target(i, scene) says where dot i wants to be: [x, y, radius, colour, alpha].
// Dots drift there, each at its own pace, and make way for the pointer.
function flock(n, target, { shy = 46 } = {}) {
  if (TOUCH) shy = Math.max(shy * 1.4, 84); // wide enough to see around a fingertip
  const dots = Array.from({ length: n }, () => null);
  return (g, s) => {
    for (let i = 0; i < n; i++) {
      const [tx, ty, r, color, alpha] = target(i, s);
      const d = dots[i] || (dots[i] = { x: rand(i) * s.w, y: rand(i + 5000) * s.h, a: 0 });
      let gx = tx;
      let gy = ty;
      const dx = tx - s.pointer.x;
      const dy = ty - s.pointer.y;
      const near = Math.hypot(dx, dy);
      if (shy && near < shy) {
        gx += (dx / (near || 1)) * (shy - near);
        gy += (dy / (near || 1)) * (shy - near);
      }
      const k = 1 - Math.exp(-s.dt * (3 + 4 * rand(i + 99)));
      d.x += (gx - d.x) * k;
      d.y += (gy - d.y) * k;
      d.a += (alpha - d.a) * k;
      g.globalAlpha = clamp(d.a);
      g.fillStyle = color;
      g.beginPath();
      g.arc(d.x, d.y, r, 0, 7);
      g.fill();
    }
  };
}

// A sound wave five dots tall. level 0 is nearly flat, 1 fills the stage.
function waveTarget(n, level) {
  const cols = Math.ceil(n / 5);
  return (i, { w, h, t, still }) => {
    const u = Math.floor(i / 5) / (cols - 1);
    const row = (i % 5) - 2;
    const time = still ? 1 : t;
    const env = Math.sin(Math.PI * u);
    const swing = env * (0.35 + 0.65 * Math.abs(Math.sin(u * 23 + time * 1.7) * Math.sin(u * 9 - time * 1.1)));
    const r = Math.max(1.6, Math.min(4.5, w / 290));
    return [w * (0.02 + 0.96 * u), h / 2 + row * (r * 1.9 + swing * level() * h * 0.2), r, GOLD, 1];
  };
}

const button = (text, onClick, cls = "story-choice") => {
  const b = el("button", { class: cls, type: "button" }, text);
  if (onClick) b.addEventListener("click", () => onClick(b));
  return b;
};
const say = (text) => el("p", { class: "story-say", "aria-live": "polite" }, text);

// ---- the pages ----

function question(papers, year) {
  return interlude("story-question", `What did our ${year} sound like?`,
    say("Every dot is a paper we published. Collect the clues along the way, and they'll reveal our fictional music persona."),
    [soundButton()], flock(papers, waveTarget(papers, () => 0.45), { shy: 70 }), {
      cue: `${TOUCH ? "Slide your finger" : "Move your cursor"} across the dots to play them. Turn the sound on to hear it.`,
      demo: (t, w, h) => [w * (0.5 - 0.36 * Math.cos(t * 0.9)), h * (0.5 + 0.05 * Math.sin(t * 2.3))],
    });
}

function songs(papers, subjects) {
  if (subjects?.status !== "ready" || subjects.items?.length < 3) return null;
  const items = subjects.items.slice(0, 5);
  const [first, second] = items;
  const total = items.reduce((a, d) => a + d.count, 0);
  let picked = false;
  // Which cluster each dot joins, in proportion to the size of the themes.
  const home = [];
  items.forEach((d, c) => {
    const size = c === items.length - 1 ? papers - home.length : Math.round((papers * d.count) / total);
    for (let k = 0; k < size; k++) home.push([c, k]);
  });
  const text = say("Which theme did we write about most this year?");
  const color = (d) => THEME_COLORS[items.indexOf(d) % THEME_COLORS.length];
  const choices = [...items].sort((a, b) => a.name.localeCompare(b.name)).map((d) => {
    const b = button(d.name, () => {
      if (picked) return;
      picked = true;
      const close = first.count - second.count < first.count * 0.1;
      text.textContent = `${d === first ? "Good ear!" : "Good guess, but not quite."} It's ${first.name.toLowerCase()}, `
        + `${close ? "just ahead of" : "ahead of"} ${second.name.toLowerCase()}. Plenty of papers belong to more than one.`;
      choices.forEach((c) => {
        c.setAttribute("aria-disabled", "true");
        c.classList.toggle("answer", c.dataset.name === first.name);
      });
      b.classList.add("picked");
      page.cue(null);
      strum(...(d === first ? [2, 4, 7] : [4, 2]));
      page.classList.add("sorted");
      page.refresh();
    });
    b.dataset.name = d.name;
    b.style.setProperty("--theme", color(d));
    return b;
  });
  const wave = waveTarget(papers, () => 0.6);
  const page = interlude("story-songs", "Every song is about something.", text, [...choices, soundButton()],
    flock(papers, (i, s) => {
      if (!picked) return wave(i, s);
      const [c, k] = home[i];
      const gap = Math.min(s.w / items.length / 13, s.h / 14.5, 13);
      const r = gap * 0.58 * Math.sqrt(k + 0.5);
      const a = k * 2.39996;
      return [(s.w * (c + 0.5)) / items.length + r * Math.cos(a), s.h / 2 + r * Math.sin(a), gap * 0.36, THEME_COLORS[c], 1];
    }), { cue: `Take a guess: ${TAP.toLowerCase()} one of the five themes.` });
  return page;
}

function door(papers, summary) {
  const share = summary.open_access?.share;
  if (!(share > 0.5)) return null; // the line below would not be true
  let open = false;
  let swing = 0;
  const text = say("There's something behind it.");
  const toggle = () => {
    open = !open;
    text.textContent = open
      ? "Most of what we published this year is free for anyone to read. So who was listening?"
      : "There's something behind it.";
    knob.textContent = open ? "Close the door" : "Open the door";
    knob.classList.toggle("primary", !open);
    page.cue(null);
    if (open) strum(0, 2, 4, 7);
    page.refresh();
  };
  const knob = button("Open the door", toggle, "story-choice primary");
  const fly = flock(papers, (i, { w, h, t, still }) => {
    const a = rand(i);
    const b = rand(i + 400);
    if (!open) return [w / 2 + (a - 0.5) * h * 0.3, h * (0.45 + b * 0.4), 2, GOLD, 0];
    const time = still ? 0 : t;
    return [w * (0.02 + 0.96 * a) + Math.sin(time * 0.6 + i) * 8, h * (0.06 + 0.88 * b) + Math.cos(time * 0.5 + i) * 8,
      1.8 + 2.2 * rand(i + 70), GOLD, 0.35 + 0.65 * rand(i + 30)];
  });
  const page = interlude("story-door", "We left the door open all year.", text, [knob, soundButton()], (g, s) => {
    const { w, h } = s;
    swing += ((open ? 1 : 0) - swing) * (1 - Math.exp(-s.dt * 4));
    const dh = h * 0.86;
    const dw = dh * 0.5;
    const x = (w - dw) / 2;
    const y = h * 0.1;
    if (swing > 0.01) {
      // An ellipse that fades out before the edges of the stage.
      g.save();
      g.translate(w / 2, h / 2);
      g.scale(Math.max(1, w / h), 1);
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, h / 2);
      glow.addColorStop(0, `rgba(255, 205, 120, ${0.55 * swing})`);
      glow.addColorStop(1, "rgba(255, 205, 120, 0)");
      g.fillStyle = glow;
      g.fillRect(-h / 2, -h / 2, h, h);
      g.restore();
    }
    g.fillStyle = swing > 0.01 ? `rgba(255, 224, 165, ${0.25 + 0.7 * swing})` : "#241f16";
    g.fillRect(x, y, dw, dh);
    // The door itself, hinged on the left and seen from slightly further away as it opens.
    const lw = dw * Math.cos(swing * 1.25);
    const lean = dh * 0.09 * Math.sin(swing * 1.25);
    g.beginPath();
    g.moveTo(x, y); g.lineTo(x + lw, y - lean); g.lineTo(x + lw, y + dh + lean); g.lineTo(x, y + dh);
    g.closePath();
    g.fillStyle = "#3a2f1f"; g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
    g.beginPath(); g.arc(x + lw * 0.86, y + dh * 0.53, Math.max(3, dh * 0.014), 0, 7); g.fillStyle = GOLD; g.fill();
    // A line of light under the closed door invites a click.
    g.fillStyle = `rgba(255, 205, 120, ${0.55 + 0.25 * Math.sin(s.t * 2)})`;
    g.fillRect(x, y + dh, dw, 3);
    g.strokeStyle = GOLD; g.lineWidth = 3; g.strokeRect(x, y, dw, dh);
    fly(g, s);
  }, { onClick: toggle, cue: `${TAP} the door to open it.` });
  page.classList.add("clickable");
  return page;
}

function people() {
  let lights = false;
  let glow = 0;
  const text = say("Somebody had to play all of this. Can you find them in the dark?");
  const b = button("Turn on all the lights", () => {
    lights = !lights;
    b.textContent = lights ? "Turn off the lights" : "Turn on all the lights";
    page.cue(null);
    text.textContent = lights ? "There they are, the people behind our year. Let's meet a few." : "Somebody had to play all of this. Can you find them in the dark?";
    if (lights) strum(0, 4, 7);
    page.refresh();
  });
  const at = { x: 0, y: 0 };
  // A decorative crowd: it fills the stage and does not stand for a number of people.
  const page = interlude("story-people", "Meet the players.", text, [b, soundButton()], (g, s) => {
    const { w, h, t, pointer } = s;
    glow += ((lights ? 1 : 0) - glow) * (1 - Math.exp(-s.dt * 3));
    const tx = pointer.on ? pointer.x : w * (0.5 + 0.38 * Math.sin(t * 0.6));
    const ty = pointer.on ? pointer.y : h * (0.5 + 0.15 * Math.sin(t * 0.9));
    const k = 1 - Math.exp(-s.dt * 9);
    at.x += (tx - at.x) * k;
    at.y += (ty - at.y) * k;
    const R = Math.max(80, Math.min(w, h) * (TOUCH ? 0.42 : 0.32));
    const light = g.createRadialGradient(at.x, at.y, 0, at.x, at.y, R);
    light.addColorStop(0, "rgba(207, 175, 114, .28)");
    light.addColorStop(1, "rgba(207, 175, 114, 0)");
    g.fillStyle = light;
    g.fillRect(0, 0, w, h);
    const size = Math.max(13, Math.min(24, h / 13));
    const rows = Math.max(2, Math.floor(h / (size * 3.1)));
    const step = size * 2.7;
    for (let row = 0; row < rows; row++) {
      const cols = Math.floor(w / step - 0.5);
      const left = (w - (cols - 0.5) * step) / 2;
      for (let c = 0; c < cols; c++) {
        const i = row * 97 + c;
        const x = left + (c + (row % 2) / 2) * step;
        const sway = s.still ? 0 : Math.sin(t * 2 + i) * 2 * glow;
        const y = ((row + 0.42) * h) / rows + sway;
        const lit = Math.max(glow, clamp(1.15 - Math.hypot(x - at.x, y - at.y) / R));
        g.globalAlpha = 0.07 + 0.93 * lit;
        g.fillStyle = lit < 0.08 ? DIM : rand(i) > 0.75 ? INK : GOLD;
        g.beginPath(); g.arc(x, y, size * 0.45, 0, 7); g.fill();
        g.beginPath(); g.arc(x, y + size * 1.45, size * 0.85, Math.PI, 0); g.fill();
      }
    }
  }, {
    cue: `${TOUCH ? "Slide your finger" : "Move your cursor"} over the crowd to shine the spotlight.`,
    demo: (t, w, h) => (lights ? null : [w * (0.5 - 0.36 * Math.cos(t * 0.7)), h * (0.5 + 0.2 * Math.sin(t * 1.1))]),
  });
  return page;
}

function harmony(papers) {
  const names = ["one voice", "two voices", "three voices", "four voices"];
  const colors = [GOLD, INK, "#e2a93b", "#b98f4a"];
  const level = [1, 0, 0, 0];
  let voices = 1;
  const text = say("This is one voice on its own.");
  const harmonyCue = () => (voices === 4 ? null
    : `${TAP} “Add a voice” ${["three times", "twice more", "once more"][voices - 1]} to build the harmony.`);
  const b = button("Add a voice", () => {
    voices = voices === 4 ? 1 : voices + 1;
    text.textContent = voices === 4 ? "Four voices, one song. So how often did we play together this year?"
      : voices === 1 ? "This is one voice on its own." : `Now it's ${names[voices - 1]}.`;
    b.textContent = voices === 4 ? "Start again" : "Add a voice";
    b.classList.toggle("primary", voices < 4);
    page.cue(harmonyCue());
    strum(...[0, 2, 4, 7].slice(0, voices));
    page.refresh();
  }, "story-choice primary");
  const per = Math.ceil(papers / 4);
  const dots = flock(papers, (i, { w, h, t, still }) => {
    const v = i % 4;
    const u = Math.floor(i / 4) / (per - 1);
    const time = still ? 0.6 : t;
    const y = Math.sin(u * Math.PI * 2 * (1.5 + v * 0.5) + time * (1.2 + v * 0.25) + v) * Math.sin(Math.PI * u);
    return [w * (0.02 + 0.96 * u), h / 2 + y * h * (0.36 - v * 0.05), Math.max(2.2, Math.min(5, w / 240)), colors[v], level[v]];
  });
  const page = interlude("story-harmony", "But the best part is the harmony.", text, [b, soundButton()], (g, s) => {
    level.forEach((_, v) => { level[v] = v < voices ? 1 : 0; });
    dots(g, s);
  }, { cue: harmonyCue(), voices: () => voices });
  return page;
}

function together(papers, music, year) {
  if (music?.status !== "ready") return null;
  const clues = ["A steady rhythm", "Songs that blend styles", "Harmony", "A door left open"];
  const on = new Set();
  let level = 0.08;
  const text = say("You've collected every clue. Together, they add up to our fictional music persona.");
  const reveal = el("a", { class: "button story-reveal", href: "#music_personality", hidden: "" }, "Meet our persona");
  const left = () => clues.length - on.size;
  const togetherCue = () => (!left() ? null : on.size
    ? `${left()} more to go.` : `${TAP} all four clues to bring our persona to life.`);
  const chips = clues.map((c, i) => {
    const b = button(c, () => {
      if (on.has(i)) on.delete(i); else on.add(i);
      b.setAttribute("aria-pressed", String(on.has(i)));
      const done = on.size === clues.length;
      text.textContent = done ? `So if our ${year} were a band, who would it be?`
        : on.size ? "Somebody's starting to take shape..." : "You've collected every clue. Together, they add up to our fictional music persona.";
      reveal.hidden = !done;
      page.cue(togetherCue());
      strum(...(done ? [0, 2, 4, 7, 9] : [i * 2, i * 2 + 2]));
      page.refresh();
    });
    b.setAttribute("aria-pressed", "false");
    b.classList.add("clue-chip");
    return b;
  });
  const dots = flock(papers, waveTarget(papers, () => level));
  const page = interlude("story-together", "Put the whole year together.", text, [...chips, reveal, soundButton()], (g, s) => {
    level += (0.08 + on.size * 0.25 - level) * (1 - Math.exp(-s.dt * 4));
    dots(g, s);
  }, { cue: togetherCue() });
  return page;
}

function band(papers) {
  let points = null;
  const img = new Image();
  img.onload = () => {
    // Sample the logo into one point per paper.
    const W = 220;
    const H = Math.round((W * img.height) / img.width);
    const c = el("canvas", { width: W, height: H });
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0, W, H);
    const px = x.getImageData(0, 0, W, H).data;
    for (let step = 14; step > 3; step -= 0.1) {
      const found = [];
      for (let y = step / 2; y < H; y += step) {
        for (let q = step / 2; q < W; q += step) {
          const o = (Math.floor(y) * W + Math.floor(q)) * 4;
          if (px[o + 3] > 128 && px[o] > 90) found.push([q / W - 0.5, y / W - H / W / 2, px[o + 2] > 190 ? INK : GOLD, step / W]);
        }
      }
      if (found.length >= papers) { points = found; break; }
    }
    page.refresh();
  };
  const wave = waveTarget(papers, () => 0.5);
  const page = interlude("story-band", "And to everyone who played this year...",
    say("Every paper of the year, back together."), [soundButton()],
    flock(papers, (i, s) => {
      if (!points || (!s.still && s.t < 1.2)) return wave(i, s);
      const [x, y, color, step] = points[Math.floor((i * points.length) / papers)];
      const size = Math.min(s.w, s.h) * 0.96;
      return [s.w / 2 + x * size, s.h / 2 + y * size, step * size * 0.44, color, 1];
    }, { shy: 48 }), {
      cue: `${TOUCH ? "Slide your finger" : "Move your cursor"} through the logo to scatter the dots. They always come back.`,
      demo: (t, w, h) => (t < 1.5 ? null : [w / 2 - Math.cos((t - 1.5) * 1.1) * Math.min(w, h) * 0.42, h * (0.5 + 0.18 * Math.sin((t - 1.5) * 1.7))]),
    });
  img.src = "img/valiant-logo.png";
  return page;
}

// summary, subjects and music are the site's JSON. A page whose data is missing is left out.
export function render(summary, subjects, music) {
  const n = Math.min(600, Math.max(100, summary.publications));
  return [question(n, summary.year), songs(n, subjects), door(n, summary), people(), harmony(n), together(n, music, summary.year), band(n)].filter(Boolean);
}
