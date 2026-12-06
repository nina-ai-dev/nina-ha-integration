// node --test ha-ui/test/nina-routines-card.test.mjs — her Routines card's rows (the user, 2026-12-06: all her routines
// on the home screen, to turn off or remove the ones the person does not like).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../www/nina/nina-domain-card.js", import.meta.url), "utf8");
const from = src.indexOf("export function routineRow(");
const routineRow = new Function(`${src.slice(from, src.indexOf("\n}\n", from) + 2).replace("export ", "")}; return routineRow;`)();

test("the person's routine: what it is, a switch, a remove", () => {
  const now = new Date(2026, 11, 6, 18, 0).getTime();
  const r = routineRow({ id: "tea", name: "Tea", when: "when kitchen.kettle becomes on", text: "timers: set 4 the tea", on: true,
    last: new Date(2026, 11, 6, 7, 5).toISOString() }, now);
  assert.deepEqual(r, { name: "Tea", what: "when kitchen.kettle becomes on: timers: set 4 the tea", last: "ran 07:05", toggle: "off tea", remove: "forget tea" });
});

test("one turned off is turned on by its switch; an earlier day's run has its date", () => {
  const now = new Date(2026, 11, 6, 18, 0).getTime();
  const r = routineRow({ id: "tea", name: "Tea", when: "at 16:00, daily", text: "music: stop", on: false, last: new Date(2026, 11, 4, 16, 0).toISOString() }, now);
  assert.equal(r.toggle, "on tea");
  assert.equal(r.last, "ran 4.12. 16:00");
});

test("her own is marked, turned off, never removed; one that never ran says nothing of it", () => {
  const r = routineRow({ id: "sleep", name: "sleep", when: "at 22:00, daily", text: "scenes: mood sleep", on: true, hers: true, last: "0001-01-01T00:00:00Z" });
  assert.equal(r.name, "sleep · hers");
  assert.equal(r.remove, "");
  assert.equal(r.last, "");
  assert.equal(r.toggle, "off sleep");
});

test("the card lists the routines' line and posts the person's hand", () => {
  assert.match(src, /\/\^routines\\\.\/\.test\(l\.key\) && Array\.isArray\(l\.items\)\) return this\.routinesOf\(l\)/);
  assert.match(src, /this\.post\("routine", arg\)/);
});
