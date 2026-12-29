// Sound for the story pages: soft plucks on a pentatonic scale, made in the browser. Off until the
// visitor turns it on.
import { el } from "./util.js";

const TOUCH = window.matchMedia("(pointer: coarse)").matches;

let audio = null;
let output = null; // where every pluck goes: a limiter, so fast strokes can be loud without crackling
let stuck = false;
let seen = null; // the audio clock at the last tap, to notice when an iPhone has quietly stopped it
let soundOn = false;
let chosen = false; // the visitor has used the sound button
const LOUD = TOUCH ? 0.32 : 0.14; // phone speakers are small

// Browsers only start sound inside a tap or click, so this runs from those. iPhones also stop it when
// the phone locks or another app plays, so it runs again on every later tap while sound is on.
function wake() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return Promise.resolve();
  // Without this, an iPhone with its silent switch on mutes the plucks (iOS 17 and later).
  if (navigator.audioSession) navigator.audioSession.type = "playback";
  if (!audio || stuck) {
    audio?.close().catch(() => {});
    stuck = false;
    audio = new Ctx();
    output = audio.createDynamicsCompressor();
    output.connect(audio.destination);
  }
  const mine = audio;
  setTimeout(() => { if (soundOn && audio === mine) stuck = mine.state !== "running"; }, 500);
  return mine.resume().catch(() => {});
}
for (const type of ["touchend", "click"]) {
  document.addEventListener(type, (e) => {
    if (!soundOn || !audio || !e.target.closest?.(".interlude, .impact")) return;
    const now = performance.now();
    // Says it is running, but its clock hasn't moved: start afresh.
    if (seen?.audio === audio && now - seen.now > 600) {
      stuck ||= audio.state === "running" && audio.currentTime - seen.time < 0.1;
      seen = null;
    }
    if (stuck || audio.state !== "running") wake();
    if (!seen) seen = { audio, now, time: audio.currentTime };
  }, { capture: true, passive: true });
}
const soundButtons = [];
const NOTES = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];

export function pluck(step, delay = 0, loud = LOUD) {
  if (!soundOn || audio?.state !== "running") return;
  const t = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.value = NOTES[((step % NOTES.length) + NOTES.length) % NOTES.length];
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(loud, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  osc.connect(gain).connect(output);
  osc.start(t);
  osc.stop(t + 1);
}
// Strums answer a tap, so they can wake the sound first if the phone stopped it.
export function strum(...steps) {
  play(() => steps.forEach((s, i) => pluck(s, i * 0.07)));
}
// "Turn it up" on Making it count: a run up the scale that gets louder over `seconds`. The name asks
// for sound, so it turns sound on, unless the visitor has turned it off.
export function turnUp(seconds) {
  if (!chosen) setSound(true);
  play(() => NOTES.forEach((_, i) => pluck(i, (i * seconds) / NOTES.length, LOUD * (0.25 + (0.75 * i) / (NOTES.length - 1)))));
}
function play(notes) {
  if (!soundOn) return;
  if (audio?.state === "running") notes(); else wake().then(notes);
}

function setSound(on) {
  soundOn = on;
  soundButtons.forEach((f) => f());
}

export function soundButton() {
  const b = el("button", { class: "story-sound", type: "button" });
  const label = () => {
    b.textContent = soundOn ? "♪ Turn sound off" : "♪ Turn sound on";
    b.classList.toggle("on", soundOn);
  };
  soundButtons.push(label);
  label();
  b.addEventListener("click", () => {
    chosen = true;
    setSound(!soundOn);
    if (soundOn) strum(0, 2, 5);
    else if (navigator.audioSession) navigator.audioSession.type = "auto";
  });
  return b;
}
