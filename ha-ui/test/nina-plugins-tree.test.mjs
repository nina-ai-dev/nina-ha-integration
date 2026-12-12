// node --test ha-ui/test/nina-plugins-tree.test.mjs — her plugins as a tree of categories (the user, 2026-12-12).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../www/nina/nina-cards.js", import.meta.url), "utf8");
const part = src.slice(src.indexOf("function pluginTree("), src.indexOf("//   type: custom:nina-plugins-card"));
const { pluginTree, pluginTally } = new Function(`${part}; return { pluginTree, pluginTally };`)();
const P = (name, category, over) => ({ name, category, ...over });
const CATS = [{ name: "persons", title: "Persons", description: "who stands in" }, { name: "skills", title: "Skills", groups: [{ name: "home", title: "Home" }] },
  { name: "services", title: "Services", groups: [{ name: "google", title: "Google" }, { name: "information", title: "Information" }] }, { name: "empty", title: "Empty" }];
const shape = (ps, cats = CATS) => pluginTree(ps, cats).map((b) => [b.title, b.groups.map((g) => [g.title, g.plugins.map((p) => p.name)])]);

test("the marketplaces' categories in their order, with their titles; one with no plugin is not shown", () => {
  assert.deepEqual(shape([P("travel", "services/information"), P("google-services", "services/google"), P("household", "skills/home"), P("persona-elio", "persons")]),
    [["Persons", [["", ["persona-elio"]]]], ["Skills", [["Home", ["household"]]]], ["Services", [["Google", ["google-services"]], ["Information", ["travel"]]]]]);
});

test("nothing is enumerated here: another marketplace's category is a branch like any", () => {
  assert.deepEqual(shape([P("chess", "games/board")], [{ name: "games" }]), [["Games", [["Board", ["chess"]]]]]);
});

test("a group not listed: by its name, after the listed; a branch not listed or no tag: under Other, never lost", () => {
  assert.deepEqual(shape([P("g", "skills/her-garden"), P("h", "skills/home"), P("a", "games/chess"), P("b", "")]),
    [["Skills", [["Home", ["h"]], ["Her garden", ["g"]]]], ["Other", [["", ["a", "b"]]]]]);
});

test("no categories (an older Nina or listing): no tree", () => {
  assert.deepEqual(pluginTree([P("a", "skills/home")], undefined), []);
  assert.deepEqual(pluginTree([P("a")], []), []);
});

test("a closed branch says how many are in use, what has an update and what is not running", () => {
  const ps = [P("a", "", { installed: true, version: "2" }), P("b", "", { installed: true }), P("c", "", { installed: true }), P("d"), P("e"), P("f", "", { builtin: true })];
  const inst = new Map([["a", { version: "1", state: "ready" }], ["b", { off: true }], ["c", { state: "failed", error: "no" }]]);
  assert.equal(pluginTally(ps, inst, new Set(["d"])), "4 of 6 in use · 1 update · 1 not running");
  assert.equal(pluginTally([P("e")], new Map(), undefined), "0 of 1 in use");
});
