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

// her face card's radio is her Radio card itself (nina-domain-card, bare; b755d4b, 2026-12-06: the same card as her
// side page), so its another-station and play/pause are that card's (the next test); her face card's own ■ and the
// prefs' radio switch stop it through her panel's music action, her app's own player only when her panel does not answer
test("her face card's radio is her Radio card, and its stop is direct", () => {
  const card = src("nina-card.js");
  assert.match(card, /scene: "music", view: "\^media_player", bare: true/);
  assert.equal(card.indexOf(`querySelector(".another")`), -1, "no radio buttons of its own beside her Radio card");
  const i = card.indexOf("  stopRadio() {");
  assert.ok(i >= 0);
  const stopRadio = card.slice(i, i + 300);
  assert.match(stopRadio, /action: "music", arg: "stop"/);
  assert.match(stopRadio, /NinaApp\?\.set\("radio", false\)/);
  assert.doesNotMatch(stopRadio, /action: "type"/);
  assert.match(card, /button\.radiost"\)\.addEventListener\("click", \(\) => \{ this\.stopRadio\(\)/);
});

test("the music domain card's buttons are her panel's music action", () => {
  const dc = src("nina-domain-card.js");
  const mb = dc.slice(dc.indexOf("  musicButtons() {"), dc.indexOf("  findBox() {"));
  assert.match(mb, /this\.post\("music", verb\)/);
  assert.doesNotMatch(mb, /action: "type"|post\("type"/);
  const post = dc.slice(dc.indexOf("  post(action, arg) {"), dc.indexOf("  musicButtons() {"));
  assert.match(post, /\/api\/do/);
  assert.match(post, /JSON\.stringify\(\{ action, arg \}\)/);
});

// The radio as in a car (the user, 2026-12-06): ⏮ ▶/⏸ ⏭ ⭐ 🔇, the play and pause one button; the ⭐ on the radio and on
// each tile is her panel's music_fav; a station's name typed plays through music_play. None is a line typed to her.
test("the radio card is a car radio's: prev, play/pause, next, favourite, mute; a station by its name", () => {
  const dc = src("nina-domain-card.js");
  const mb = dc.slice(dc.indexOf("  musicButtons() {"), dc.indexOf("  findBox() {"));
  for (const v of ['"prev"', '"next"', '"fav"', '"mute"', '"unmute"', '"again"', '"stop"']) assert.ok(mb.includes(v), `no ${v}`);
  assert.match(mb, /\[on \? "stop" : "again"/, "play and pause are one button");
  assert.match(mb, /post\("music_fav"/);
  const tiles = dc.slice(dc.indexOf("  stationsOf(l) {"), dc.indexOf("  timersOf(l) {"));
  assert.match(tiles, /post\("music_fav"/);
  assert.match(tiles, /post\("music_play", it\.text\)/);
  const find = dc.slice(dc.indexOf("  findBox() {"), dc.indexOf("  resultsOf(q, found) {"));
  assert.match(find, /post\("music_search", name\)/, "the box searches");
  assert.match(find, /post\("music_search", ""\)/, "an emptied box clears the search");
  const res = dc.slice(dc.indexOf("  resultsOf(q, found) {"), dc.indexOf("  connectedCallback()"));
  assert.match(res, /post\("music_play_id", it\.id\)/, "a result plays that very stream");
  assert.match(res, /post\("music_search", ""\)/, "✕ clears it");
  assert.doesNotMatch(find + res + tiles, /post\("type"|action: "type"/);
});

test("CONTROL: the check sees a typed line where one is (the surprises' question)", () => {
  const cards = src("nina-cards.js");
  const ask = handlers(cards, `querySelector(".ask")`);
  assert.ok(ask.length >= 1);
  assert.match(ask[0], /action: "type"/);
});
