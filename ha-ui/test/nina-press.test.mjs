// node --test ha-ui/test/nina-press.test.mjs — a press seen (the user, 2026-12-10: Save and Read now gave no sign of
// the press): a button shows the other colour for half a second, then its own again; a switch is not flashed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../www/nina/nina-ui.js", import.meta.url), "utf8");
const part = src.slice(src.indexOf("export const PRESS_MS"), src.indexOf("if (typeof document !== \"undefined\" && !window.ninaPressSeen)")).replaceAll("export ", "");
const timers = [];
const make = new Function("getComputedStyle", "setTimeout", "clearTimeout", `${part}; return { pressed, PRESS_MS };`);
const { pressed, PRESS_MS } = make((b) => ({ backgroundColor: b.bg }), (f, ms) => (timers.push({ f, ms }), timers.length), () => {});

const button = (bg, attrs = {}, classes = []) => {
  const style = new Map();
  return {
    bg, disabled: false, ...attrs.props,
    classList: { contains: (c) => classes.includes(c) },
    hasAttribute: (a) => a in (attrs.attrs || {}),
    style: { setProperty: (k, v, p) => style.set(k, [v, p]), removeProperty: (k) => style.delete(k), get: (k) => style.get(k) },
  };
};

test("an orange button turns gray for half a second, then its own again", () => {
  timers.length = 0;
  const save = button("rgb(217, 119, 87)");
  pressed(save);
  assert.deepEqual(save.style.get("background-color"), ["rgb(112, 112, 112)", "important"]);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, PRESS_MS);
  assert.equal(PRESS_MS, 500);
  timers[0].f();
  assert.equal(save.style.get("background-color"), undefined);
});

test("a gray button (and any other) turns orange; pressed again during its flash, it keeps its own colour", () => {
  timers.length = 0;
  const read = button("rgba(0, 0, 0, 0.4)");
  pressed(read);
  assert.deepEqual(read.style.get("background-color"), ["rgb(217, 119, 87)", "important"]);
  read.bg = "rgb(217, 119, 87)"; // as it looks in its flash
  pressed(read);
  assert.deepEqual(read.style.get("background-color"), ["rgb(217, 119, 87)", "important"], "still the flash of a gray one");
});

test("a switch, mic and voice, a day, a disabled button: no flash", () => {
  timers.length = 0;
  for (const b of [button("rgb(217, 119, 87)", {}, ["switch"]), button("rgba(0, 0, 0, 0.4)", { attrs: { "data-p": "" } }),
    button("rgba(0, 0, 0, 0.4)", { attrs: { "aria-pressed": "" } }), button("rgb(217, 119, 87)", { props: { disabled: true } })]) {
    pressed(b);
    assert.equal(b.style.get("background-color"), undefined);
  }
  pressed(undefined);
  assert.equal(timers.length, 0);
});
