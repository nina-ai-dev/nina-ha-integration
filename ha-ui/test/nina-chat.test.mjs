// node --test ha-ui/test/nina-chat.test.mjs: what the chat shows of her events, in the order her log has them
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// the hub lives in nina-presenter.js since her screens' presenter split (it was nina-card.js's): its object, run here
// with a fake stream
const SRC = readFileSync(process.env.NINA_PRESENTER || new URL("../www/nina/nina-presenter.js", import.meta.url), "utf8");
const from = SRC.indexOf("export const hub = window.__ninaHub"), to = SRC.indexOf("\n});\n", from) + 5;
if (from < 0) throw new Error("nina-presenter.js: no hub");
const HUB = SRC.slice(from, to).replace(/^export /, "");

function chat() {
  const es = new EventTarget(), window = {};
  const hub = new Function("window", "ninaStream", "fetch", "requestAnimationFrame", "setTimeout", "localStorage", "hushKeeper", HUB + "; return hub;")(
    window, () => es, () => new Promise(() => {}), () => {}, () => 1, { setItem() {}, getItem() {} }, () => ({}));
  hub.start("http://p");
  const ev = (...all) => all.forEach((e) => es.dispatchEvent(new MessageEvent("ev", { data: JSON.stringify(e) })));
  return { ev, hub, shown: () => hub.msgs.map((m) => m.cls.split(" ")[0] + ": " + m.text) };
}
// a name alone (her log, 2026-12-01 18:59:27): its turn first, its transcript 1.5 s after the sound
const call = (seq) => [{ ev: "vad_start", seq }, { ev: "bare_name", seq }, { ev: "vad_end", seq }, { ev: "turn", turn: seq, text: "Nina" }];
const yes = [{ ev: "said", text: "Yes?" }, { ev: "reply_done", said: "Yes?" }];

test("a name said once is shown once, as it was heard", () => {
  for (const [heard, shown] of [["Nina.", "Nina."], ["Hey Nina.", "Hey Nina."], ["Нина!", "Нина!"], ["ニーナ", "ニーナ"], ["", "Nina"]]) {
    const { ev, shown: all } = chat();
    ev(...call(38), { ev: "said", text: "Yes?" }, { ev: "interim", seq: 38, text: heard }, { ev: "heard", seq: 38, text: heard }, yes[1]);
    assert.deepEqual(all(), ["user: " + shown, "nina: Yes?"]);
  }
});

test("the words after the name are shown once too, in any language", () => {
  for (const [heard, rest] of [["Nina, what time is it?", "what time is it"], ["Nina, cât e ceasul?", "cât e ceasul"], ["Нина, который час?", "который час"]]) {
    const { ev, shown } = chat();
    ev(...call(5), { ev: "heard", seq: 5, text: heard }, ...yes, { ev: "turn", turn: 6, text: rest }, { ev: "said", text: "Seven." }, { ev: "reply_done", said: "Seven." });
    assert.deepEqual(shown(), ["user: " + heard, "nina: Yes?", "nina: Seven."]);
  }
});

test("what is said next is its own, also when it is her name again", () => {
  const { ev, shown } = chat();
  ev(...call(5), { ev: "heard", seq: 5, text: "Nina." }, ...yes);
  ev({ ev: "vad_start", seq: 6 }, { ev: "heard", seq: 6, text: "What time is it?" }, { ev: "turn", text: "What time is it?" }, { ev: "said", text: "Seven." }, { ev: "reply_done", said: "Seven." });
  ev({ ev: "attention", awake: false }, ...call(7), { ev: "heard", seq: 7, text: "Hey Nina." }, ...yes);
  assert.deepEqual(shown(), ["user: Nina.", "nina: Yes?", "user: What time is it?", "nina: Seven.", "user: Hey Nina.", "nina: Yes?"]);
});

test("two calls are two, and each transcript goes to its own", () => {
  const { ev, shown } = chat();
  ev(...call(1), ...call(2), { ev: "heard", seq: 2, text: "Hey Nina." }, { ev: "heard", seq: 1, text: "Nina!" });
  assert.deepEqual(shown(), ["user: Nina!", "user: Hey Nina."]);
});

test("a transcript before its turn, a typed line, a note between: as before", () => {
  const a = chat();
  a.ev({ ev: "vad_start", seq: 3 }, { ev: "bare_name", seq: 3 }, { ev: "heard", seq: 3, text: "Nina." }, { ev: "turn", text: "Nina" });
  assert.deepEqual(a.shown(), ["user: Nina."]);
  a.ev({ ev: "typed", text: "hello" }, { ev: "turn", text: "hello" });
  assert.deepEqual(a.shown(), ["user: Nina.", "user: hello"]);
  const b = chat();
  b.ev({ ev: "vad_start", seq: 4 }, { ev: "bare_name", seq: 4 }, { ev: "turn", note: true, text: "NOTE (x): y" }, { ev: "turn", text: "Nina" }, { ev: "heard", seq: 4, text: "Nina." });
  assert.deepEqual(b.shown().filter((x) => x.startsWith("user")), ["user: Nina."]);
});
