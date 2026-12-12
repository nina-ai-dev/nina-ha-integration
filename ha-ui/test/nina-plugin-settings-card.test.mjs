// A plugin with settings and no card of its own gets her generic settings card on her Settings page (the kitchen's
// Mealie and Grocy, the feeds' list: found on Nina Pocket, 2026-12-12: fields declared, a place in her files, and
// nowhere on her screens to set them, so no Configure either).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const cards = readFileSync(new URL("../www/nina/nina-cards.js", import.meta.url), "utf8");
const side = readFileSync(new URL("../www/nina/side.html", import.meta.url), "utf8");
const from = cards.indexOf("function settingsValues("), to = cards.indexOf("class NinaPluginSettingsCard");
const settingsValues = new Function(cards.slice(from, to) + "; return settingsValues;")();

const FIELDS = [{ key: "mealie_url", kind: "url" }, { key: "mealie_token", kind: "secret" }, { key: "note", kind: "text" }];

test("Save sends every plain field as typed and a secret only when one was typed", () => {
  assert.deepEqual(settingsValues(FIELDS, { mealie_url: " http://mealie.local ", mealie_token: "", note: "" }),
    { mealie_url: "http://mealie.local", note: "" });               // the kept secret is not touched, an emptied field is cleared
  assert.deepEqual(settingsValues(FIELDS, { mealie_url: "http://m", mealie_token: " t0ken ", note: "x" }),
    { mealie_url: "http://m", mealie_token: "t0ken", note: "x" });
  assert.deepEqual(settingsValues(undefined, {}), {});
});

// the page's own lines, run on what her panel tells: which plugins get the generic card
const lines = side.slice(side.indexOf("const carded = new Set("), side.indexOf("// her settings page: her own cards"));
const generic = (theirSettings, settings) => {
  new Function("theirSettings", "state", lines)(theirSettings, { facts: { settings: { market: { settings } } } });
  return theirSettings;
};

test("a plugin with fields and no settings card of its own gets her generic card, tagged with its name", () => {
  const got = generic([["nina-prana-card", {}, "prana"]], [
    { name: "kitchen", fields: [{ key: "mealie_url" }] }, { name: "feeds", fields: [{ key: "feeds" }] },
    { name: "prana", fields: [{ key: "address" }] },         // has its own card: not a second one
    { name: "empty", fields: [] }]);                          // nothing to set: no card
  assert.deepEqual(got, [["nina-prana-card", {}, "prana"],
    ["nina-plugin-settings-card", { plugin: "kitchen" }, "kitchen"], ["nina-plugin-settings-card", { plugin: "feeds" }, "feeds"]]);
});

test("a panel that tells no market (an older Nina) adds nothing", () => {
  const theirs = [["nina-tuya-card", {}, "tuya"]];
  new Function("theirSettings", "state", lines)(theirs, {});
  assert.equal(theirs.length, 1);
});

test("the card is defined, never shows a secret's value, and saves through plugin_config", () => {
  assert.match(cards, /customElements\.define\("nina-plugin-settings-card", NinaPluginSettingsCard\)/);
  const body = cards.slice(to, cards.indexOf('customElements.define("nina-plugin-settings-card"'));
  assert.match(body, /if \(f\.kind === "secret"\) i\.placeholder = /);   // a secret's field starts empty
  assert.doesNotMatch(body, /f\.kind === "secret"[^;]*i\.value = f\./);
  assert.match(body, /this\.act\("plugin_config", JSON\.stringify\(\{ plugin: name, values: settingsValues\(card\.fields, typed\) \}\)/);
});

test("the Plugins card says her panel's premises choice above the list, and nothing when there is none", () => {
  const body = cards.slice(cards.indexOf("class NinaPluginsCard"), cards.indexOf("class NinaPluginSettingsCard"));
  assert.match(body, /<div class="note prem" hidden><\/div><h4>Available<\/h4>/);
  assert.match(body, /prem\.hidden = !v\.premises; prem\.textContent = v\.premises \|\| "";/);
});

test("an installed plugin without a process has Off too (the way to choose between two that bind her); Restart only with one", () => {
  const body = cards.slice(cards.indexOf("class NinaPluginsCard"), cards.indexOf("class NinaPluginSettingsCard"));
  assert.match(body, /if \(inst\.off\) mini\("On", "plugin_enable"/);
  assert.match(body, /else \{ mini\("Off", "plugin_disable", [^;]*; if \(inst\.state\) mini\("Restart", "plugin_restart"/);
  assert.doesNotMatch(body, /else if \(inst\.state\) \{ mini\("Off"/);
});
