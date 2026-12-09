// node --test ha-ui/test/nina-stream.test.mjs — the one stream of a screen, on fake windows and a fake EventSource
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const SRC = readFileSync(new URL("../www/nina/nina-stream.js", import.meta.url), "utf8");
const flush = () => new Promise((r) => setTimeout(r, 0));

function world() {
  const opened = [], timers = [];
  class EventSource extends EventTarget {
    constructor(url) { super(); this.url = url; this.closed = false; opened.push(this); }
    close() { this.closed = true; }
    send(kind, data) { this.dispatchEvent(new MessageEvent(kind, { data })); }
  }
  const page = (parent, origin = "http://p:8791") => {
    const w = new EventTarget();
    Object.assign(w, { location: { origin } });
    w.parent = parent || w;
    const run = () => new Function("window", "location", "EventSource", "addEventListener", "setTimeout", "clearTimeout", SRC)(
      w, w.location, EventSource, w.addEventListener.bind(w), (f, ms) => timers.push({ f, ms }), () => {});
    run();
    w.run = run;
    w.stream = () => w.__ninaStreams[origin];
    w.hear = (kind) => { const got = []; w.stream().addEventListener(kind, (e) => got.push(e.data)); return got; };
    w.fire = (kind, persisted) => { const e = new Event(kind); e.persisted = persisted; w.dispatchEvent(e); };
    return w;
  };
  return { opened, timers, page, live: () => opened.filter((e) => !e.closed) };
}

test("a screen, its frame and a frame in that have one stream, and all hear it", () => {
  const { opened, page } = world(), shell = page(), side = page(shell), inner = page(side);
  shell.run(); side.run(); // loaded twice: still one
  const a = shell.hear("ev"), b = side.hear("ev"), c = inner.hear("ev");
  assert.equal(opened.length, 1);
  assert.equal(opened[0].url, "http://p:8791/api/events");
  opened[0].send("ev", "x");
  assert.deepEqual([a, b, c], [["x"], ["x"], ["x"]]);
});

test("a card's own maker uses it and opens none", () => {
  const { opened, page } = world(), side = page(page());
  let made = 0;
  (side.__ninaStreams["http://p:8791"] ||= (() => { made++; return {}; })());
  assert.deepEqual([made, opened.length], [0, 1]);
});

test("who listens late is told what stands, and nothing once it is down", async () => {
  const { opened, page } = world(), shell = page();
  opened[0].onopen(); opened[0].send("status", "s1"); opened[0].send("status", "s2"); opened[0].send("ev", "gone");
  const side = page(shell), up = side.hear("up"), status = side.hear("status"), ev = side.hear("ev");
  await flush();
  assert.deepEqual([up.length, status, ev], [1, ["s2"], []]);
  opened[0].onerror();
  const late = side.hear("up"), lateS = side.hear("status");
  await flush();
  assert.deepEqual([late, lateS], [[], []]);
});

test("a page that is left closes it, and one the browser brings back opens it again", () => {
  const { opened, page, live } = world(), shell = page(), got = shell.hear("ev");
  shell.fire("pagehide");
  assert.equal(live().length, 0);
  opened[0].send("ev", "of the closed one");
  shell.fire("pageshow", false);
  assert.equal(live().length, 0);
  shell.fire("pageshow", true); shell.fire("pageshow", true);
  assert.equal(live().length, 1);
  live()[0].send("ev", "new");
  assert.deepEqual(got, ["new"]);
  page(); // the page loaded again
  assert.equal(live().length, 2);
});

test("a frame that is left or gone is told no more, and the others are", () => {
  const { opened, page, live } = world(), shell = page(), side = page(shell);
  const a = shell.hear("ev"), b = side.hear("ev");
  side.fire("pagehide");
  opened[0].send("ev", "1");
  side.fire("pageshow", true);
  opened[0].send("ev", "2");
  shell.__ninaScreen.join(() => { throw new Error("a frame that is gone"); });
  opened[0].send("ev", "3"); opened[0].send("ev", "4");
  assert.deepEqual([a, b, live().length], [["1", "2", "3", "4"], ["2", "3", "4"], 1]);
});

test("an error closes it, says so, and opens one again after 5 s", () => {
  const { opened, timers, page, live } = world(), shell = page(), side = page(shell), down = side.hear("down");
  opened[0].onerror(); opened[0].onerror(); // the second is of a closed stream
  assert.deepEqual([down.length, live().length, timers.length, timers[0].ms], [1, 0, 1, 5000]);
  timers[0].f();
  assert.equal(live().length, 1);
});

test("in a frame of another origin it has its own", () => {
  const { opened, page } = world();
  page(page(null, "http://ha:8123"), "http://p:8791");
  assert.equal(opened.length, 2);
  const w = { get location() { throw new Error("cross-origin"); } };
  page(w);
  assert.equal(opened.length, 3);
});
