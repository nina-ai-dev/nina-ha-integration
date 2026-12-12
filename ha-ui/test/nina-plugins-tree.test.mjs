// node --test ha-ui/test/nina-plugins-tree.test.mjs — her plugins as a tree of categories (the user, 2026-12-12).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../www/nina/nina-cards.js", import.meta.url), "utf8");
const part = src.slice(src.indexOf("const PLUGIN_BRANCHES ="), src.indexOf("//   type: custom:nina-plugins-card"));
const { pluginTree, pluginTally } = new Function(`${part}; return { pluginTree, pluginTally };`)();
const P = (name, category, over) => ({ name, category, ...over });
const shape = (ps) => pluginTree(ps).map((b) => [b.key, b.groups.map((g) => [g.title, g.plugins.map((p) => p.name)])]);

test("the branches in their order, whatever the listing's; the groups by name", () => {
  assert.deepEqual(shape([P("tuya", "management/devices"), P("host", "management/her-machines"), P("travel", "services/information"),
    P("google-services", "services/google"), P("household", "skills/home"), P("persona-elio", "persons")]), [
    ["persons", [["", ["persona-elio"]]]], ["skills", [["Home", ["household"]]]],
    ["services", [["Google", ["google-services"]], ["Information", ["travel"]]]],
    ["management", [["Devices", ["tuya"]], ["Her machines", ["host"]]]]]);
});

test("no category or an unknown branch: under Other, never lost", () => {
  assert.deepEqual(shape([P("a", "games/chess"), P("b", ""), P("c", "skills")]), [["skills", [["", ["c"]]]], ["other", [["", ["a", "b"]]]]]);
});

test("no plugin has a category (an older Nina): no tree", () => assert.deepEqual(pluginTree([P("a"), P("b", "")]), []));

test("a closed branch says how many are in use, what has an update and what is not running", () => {
  const ps = [P("a", "", { installed: true, version: "2" }), P("b", "", { installed: true }), P("c", "", { installed: true }), P("d"), P("e"), P("f", "", { builtin: true })];
  const inst = new Map([["a", { version: "1", state: "ready" }], ["b", { off: true }], ["c", { state: "failed", error: "no" }]]);
  assert.equal(pluginTally(ps, inst, new Set(["d"])), "4 of 6 in use · 1 update · 1 not running");
  assert.equal(pluginTally([P("e")], new Map(), undefined), "0 of 1 in use");
});
