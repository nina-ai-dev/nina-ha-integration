// node --test ha-ui/test/nina-first-face.test.mjs — her first face waits for who she is now (the user, 2026-12-06: on
// the phone, a default look and then, after her mood was worked out, another): the card's first face() is called at once
// only when her mood or a stand-in is known; else it waits for it (render) or FIRST_FACE_MS, never a guess put up first.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const card = readFileSync(new URL("../www/nina/nina-card.js", import.meta.url), "utf8");

test("the first face waits for her mood, then is put up once", () => {
  assert.match(card, /const FIRST_FACE_MS = \d+;/);
  const start = card.slice(card.indexOf("her first face waits for who she is now"), card.indexOf("if (this.c.input)"));
  assert.match(start, /if \(this\.faceKnown\(\)\) setTimeout\(\(\) => this\.face\(\), 0\)/, "at once only when known");
  const known = card.slice(card.indexOf("  faceKnown() {"), card.indexOf("  // standIn:"));
  assert.match(known, /if \(!hub\.personas\) return false;/, "who is here must be known, not only Nina's look");
  assert.match(start, /this\.faceWait = setTimeout\([^]*FIRST_FACE_MS\)/, "else it waits");
  assert.doesNotMatch(start, /^\s*setTimeout\(\(\) => this\.face\(\), 0\);\s*\/\/ after Home Assistant/m, "no unconditional first face");
  const render = card.slice(card.indexOf("  render() {"), card.indexOf("  render() {") + 600);
  assert.match(render, /if \(this\.faceWait && this\.faceKnown\(\)\) \{ clearTimeout\(this\.faceWait\); this\.faceWait = null; this\.face\(\); \}/,
    "her mood arriving puts up the first face");
});
