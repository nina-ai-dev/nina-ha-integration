// node --test ha-ui/test/nina-radio-controls.test.mjs — her radio and music cards control the radio directly (the
// maintainer, 2026-12-05: "next station" went through the chat): every music control posts her panel's music action
// (or her app's own player), never a typed line to her voice model.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (f) => readFileSync(new URL(`../www/nina/${f}`, import.meta.url), "utf8");

// the click handlers bound to these controls' selectors, as written
function handlers(js, selector) {
  const out = [];
  for (let i = js.indexOf(selector); i >= 0; i = js.indexOf(selector, i + 1)) out.push(js.slice(i, i + 600));
  return out;
}

test("the radio card's another-station and stop are direct", () => {
  const card = src("nina-card.js");
  const another = handlers(card, `querySelector(".another")`);
  assert.equal(another.length, 1);
  assert.match(another[0], /action: "music", arg: "next"/);
  assert.doesNotMatch(another[0], /action: "type"/);
  const stop = handlers(card, `body.querySelector(".stop")`);
  assert.ok(stop.length >= 1 && stop.every((h) => /stopRadio\(\)/.test(h.split("\n")[0])));
  const stopRadio = card.slice(card.indexOf("  stopRadio() {"), card.indexOf("  stopRadio() {") + 300);
  assert.match(stopRadio, /NinaApp\.set\("radio", false\)/);
  assert.match(stopRadio, /action: "music", arg: "stop"/);
});

test("the music domain card's buttons are her panel's music action", () => {
  const dc = src("nina-domain-card.js");
  const mb = dc.slice(dc.indexOf("  musicButtons() {"), dc.indexOf("  connectedCallback()"));
  assert.match(mb, /action: "music", arg: verb/);
  assert.doesNotMatch(mb, /action: "type"/);
});

test("CONTROL: the check sees a typed line where one is (the surprises' question)", () => {
  const cards = src("nina-cards.js");
  const ask = handlers(cards, `querySelector(".ask")`);
  assert.ok(ask.length >= 1);
  assert.match(ask[0], /action: "type"/);
});
