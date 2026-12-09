// node --test ha-ui/test/nina-radio-warning.test.mjs — a station that gave no sound, on her Radio card, as one short
// readable line (the user, 2026-12-06: the long one, a directory title and a decoder's error, "is not helpful… absolutely
// impossible to read").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../www/nina/nina-domain-card.js", import.meta.url), "utf8");
const body = src.slice(src.indexOf("export function radioWarning(w) {"), src.indexOf("\n}\n", src.indexOf("export function radioWarning(w) {")) + 2);
const radioWarning = new Function(`${body.replace("export ", "")}; return radioWarning;`)();

test("a long directory title and a decoder's error become one short line", () => {
  const line = radioWarning({
    station: "# TOP 100 DJ CHARTS - DJ REMIX & CHARTS RADIO @ TikTok Charts, Electronic Music, EDM, House",
    why: "did not play: Failed to decode https://breakz-high.rautemusik.fm/?ref=radiobrowser-top100-djcharts; CURL failed: The requested URL returned error: 404",
  });
  assert.equal(line, "No sound from TOP 100 DJ CHARTS · ⏭ another");
  assert.ok(line.length <= 60, line);
  assert.doesNotMatch(line, /http|CURL|404|decode/);
});

test("each kind in plain words", () => {
  assert.equal(radioWarning({ station: "BBC Radio 6 Music", why: "the stream stalled" }), "BBC Radio 6 Music went silent · ⏭ another");
  assert.equal(radioWarning({ station: "Nowhere Radio", why: "was not found" }), "Nowhere Radio: not found · ⏭ another");
  assert.equal(radioWarning({ station: "France Inter", why: "the player is not reachable" }), "The player is not answering");
  assert.equal(radioWarning({ station: "Radio Swiss Jazz", why: "gave no sound in 8 s" }), "No sound from Radio Swiss Jazz · ⏭ another");
  assert.match(radioWarning({ station: "A very long station name that never seems to end at all", why: "gave no sound" }), /^No sound from .{1,26}… · ⏭ another$/);
});
