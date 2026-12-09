// node --test ha-ui/test/nina-face-hold.test.mjs — her first face stays a moment before her mood swaps it (the user,
// 2026-12-05: at her start, the face kept on the screen was at once replaced by her mood of the day, "one person
// appears and immediately a new person"). swap() as written in nina-card.js, run with mocked timers.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const card = readFileSync(new URL("../www/nina/nina-card.js", import.meta.url), "utf8");
const hold = +card.match(/const FACE_HOLD_MS = (\d+);/)[1];
const body = card.slice(card.indexOf("  swap(name) {") + "  swap(name) {".length, card.indexOf("  getCardSize()"));
const swap = new Function("FACE_HOLD_MS", `return function swap(name) {${body.slice(0, body.lastIndexOf("}"))}}`)(hold);

// a card whose fade (the part after the hold) only records which face it swapped to
function rig(persona) {
  const c = { persona, swapped: [], swap };
  c.root = { querySelector: () => ({ style: {}, replaceChildren() {}, classList: { remove() {} }, querySelector: () => null }) };
  c.face = (n) => { c.persona = n; c.swapped.push(n); c.faceAt = Date.now(); c.frames = { neutral: { complete: true } }; };
  c.render = () => {};
  return c;
}

test("a mood that arrives right after her first face waits for the hold, then swaps once, to the latest", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const c = rig("graphite");
  c.faceAt = Date.now(); // her first face, just put up
  c.swap("inkblue");
  t.mock.timers.tick(500);
  c.swap("porcelain"); // her mood moved again while the first face is held
  t.mock.timers.tick(hold - 600);
  assert.deepEqual(c.swapped, [], "swapped during the hold");
  t.mock.timers.tick(100); // the hold is over: the fade-out starts
  t.mock.timers.tick(900); // the fade-out (0.9 s): the new face
  assert.deepEqual(c.swapped, ["porcelain"]);
});

test("CONTROL: a mood that changes long after the face was put up swaps at once (after the fade)", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const c = rig("graphite");
  c.faceAt = Date.now() - hold - 1;
  c.swap("inkblue");
  t.mock.timers.tick(900);
  assert.deepEqual(c.swapped, ["inkblue"]);
});

test("a held mood that returns to the face shown is not swapped", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const c = rig("graphite");
  c.faceAt = Date.now();
  c.swap("inkblue");
  c.swap("graphite");
  t.mock.timers.tick(hold + 2000);
  assert.deepEqual(c.swapped, []);
});
