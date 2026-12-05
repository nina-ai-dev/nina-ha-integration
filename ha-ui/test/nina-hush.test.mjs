// node --test ha-ui/test/nina-hush.test.mjs — her screens' players while the person and she talk: paused at her
// panel's hush, played on at continue only if the person left them alone (nina-hush.js, the presenter's keeper)
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis.window || {}; // the presenter's hub lives on window (no DOM needed: her app's WebView runs it too)
const { hushKeeper, youTube, mediaElements } = await import("../www/nina/nina-hush.js");
const { hub } = await import("../www/nina/nina-presenter.js");

// a YouTube player as the stage drives it: its commands by postMessage, its state reported back
function tube(playing = true) {
  const p = { playing, got: [] };
  p.cmd = (f) => { p.got.push(f); if (f === "pauseVideo") p.playing = false; if (f === "playVideo") p.playing = true; };
  return p;
}

test("a video playing is paused at hush and plays on at continue; twice changes nothing", () => {
  const k = hushKeeper(), v = tube(), key = {};
  const ps = () => [youTube(key, v.cmd, () => v.playing, () => true)];
  assert.equal(k.hush(ps()), 1);
  k.hush(ps()); // a second hush in the same exchange
  assert.deepEqual(v.got, ["pauseVideo"]);
  assert.ok(k.holds(key));
  assert.equal(k.continue(), 1);
  k.continue();
  assert.deepEqual(v.got, ["pauseVideo", "playVideo"]);
  assert.ok(!k.holds(key));
});

test("CONTROL: what the person paused, skipped or closed meanwhile is not played on", () => {
  const k = hushKeeper(), touched = tube(), closed = tube(), left = tube(), a = {}, b = {}, c = {};
  let open = true;
  k.hush([youTube(a, touched.cmd, () => touched.playing, () => true), youTube(b, closed.cmd, () => closed.playing, () => open),
    youTube(c, left.cmd, () => left.playing, () => true)]);
  k.touched(a); // the person's ⏸ or ⏭ (or her screen tool, asked)
  open = false; // the stage closed
  assert.equal(k.continue(), 1);
  assert.deepEqual(touched.got, ["pauseVideo"]);
  assert.deepEqual(closed.got, ["pauseVideo"]);
  assert.deepEqual(left.got, ["pauseVideo", "playVideo"]);
});

test("CONTROL: nothing playing at hush: nothing paused, nothing played at continue", () => {
  const k = hushKeeper(), v = tube(false);
  assert.equal(k.hush([youTube({}, v.cmd, () => v.playing, () => true), null]), 0);
  assert.equal(k.continue(), 0);
  assert.deepEqual(v.got, []);
  assert.equal(k.continue(), 0); // a continue with no hush before it
});

test("a video or audio element: paused, played on; played by the person meanwhile: theirs", () => {
  class El extends EventTarget {
    constructor() { super(); this.paused = false; this.ended = false; this.isConnected = true; this.got = []; }
    pause() { this.paused = true; this.got.push("pause"); }
    play() { this.paused = false; this.got.push("play"); this.dispatchEvent(new Event("play")); return Promise.resolve(); }
  }
  const root = (els) => ({ querySelectorAll: () => els });
  let k = hushKeeper(), e = new El();
  k.hush(mediaElements(root([e]), k));
  assert.ok(k.holds(e));
  k.continue();
  assert.deepEqual(e.got, ["pause", "play"]);
  k = hushKeeper(); e = new El();
  k.hush(mediaElements(root([e]), k));
  e.play(); // the person's ▶ while she listens
  assert.ok(!k.holds(e));
  k.continue();
  assert.deepEqual(e.got, ["pause", "play"], "CONTROL: played again by the keeper");
});

test("the presenter: her panel's hush and continue reach every card's stage players, and their program audio", () => {
  const v = tube(), key = {};
  let audio = 0;
  const card = { stagePlayers: () => [youTube(key, v.cmd, () => v.playing, () => true)], stageAudio: () => audio++ };
  hub.cards.add(card);
  try {
    hub.hushEv(true);
    assert.deepEqual(v.got, ["pauseVideo"]);
    assert.ok(hub.keeper().holds(key), "a held video still counts as the screen's program");
    hub.hushEv(false);
    assert.deepEqual(v.got, ["pauseVideo", "playVideo"]);
    assert.equal(audio, 2);
  } finally { hub.cards.delete(card); }
});
