// node --test ha-ui/test/nina-sensors-card.test.mjs — her own Sensors card (the maintainer, 2026-12-08: "card should be
// from Nina because there is sensors and ventilation and everything in devices"): her rooms from her panel's rooms.nina
// line, the machine she runs on from the host plugin's state when supervised; folded, one line with a warning first.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../www/nina/nina-sensors-card.js", import.meta.url), "utf8");
const part = src.slice(src.indexOf("const esc ="), src.indexOf("class NinaSensorsCard")).replaceAll("export function", "function");
const { vent, machine, foldedLine } = new Function(`${part}; return { vent, machine, foldedLine };`)();

const rooms = [
  { name: "bedroom", temperature: 21.3, humidity: 44.6, ventilation: { unit: "u1", power: "on", preset: "night" }, thermometer: true, unit: true },
  { name: "office", thermometer: true },
  { name: "lab", ventilation: { unit: "u2", power: "off" }, unit: true },
  { name: "hall", unit: true },
];
const host = (over) => ({ ev: "plugin", plugin: "host", event: "host_state", supervise: true, limit: 75, stop: 85, celsius: 52.04, zone: "cpu-thermal", over: false, stopping: false, ...over });

test("a room's ventilation as her world believes it; a unit she is not sure of now; none", () => {
  assert.equal(vent(rooms[0]), "🌀 on, night");
  assert.equal(vent(rooms[2]), "🌀 off");
  assert.equal(vent({ ventilation: { power: "on", preset: "normal" } }), "🌀 on");
  assert.equal(vent(rooms[3]), "🌀 ?");
  assert.equal(vent(rooms[1]), "");
});

test("folded: the rooms' temperatures, humidity and ventilation on one line; a thermometer with no reading now, a dash", () => {
  assert.equal(foldedLine(rooms, null), "bedroom <b>21.3°</b> 45 % 🌀 on, night · office – · lab 🌀 off · hall 🌀 ?");
  assert.equal(foldedLine([], null), "");
});

test("this machine: a row only when the host plugin supervises it and has read it", () => {
  assert.equal(machine(null), null, "no host plugin");
  assert.equal(machine(host({ supervise: false })), null, "supervision off");
  assert.equal(machine(host({ celsius: undefined })), null, "no reading yet");
  assert.deepEqual(machine(host()), { celsius: 52.04, limit: 75, stop: 85, zone: "cpu-thermal", level: 0 });
  assert.equal(machine(host({ celsius: 75, over: true })).level, 1, "at the warning");
  assert.equal(machine(host({ celsius: 86, over: true, stopping: true })).level, 2, "at the stop");
  assert.equal(machine(host({ celsius: 85, over: false, stopping: false })).level, 2, "at the stop by its numbers");
});

test("folded: the machine last when fine, first and marked when it warns, stronger at its stop", () => {
  const one = [rooms[0]];
  assert.equal(foldedLine(one, machine(host())), "bedroom <b>21.3°</b> 45 % 🌀 on, night · this machine <b>52.0°</b>");
  assert.equal(foldedLine(one, machine(host({ celsius: 78.2, over: true }))), `<b class="warn">this machine <b>78.2°</b>: past 75°</b> · bedroom <b>21.3°</b> 45 % 🌀 on, night`);
  assert.equal(foldedLine(one, machine(host({ celsius: 85.5, over: true, stopping: true }))), `<b class="stop">this machine <b>85.5°</b>: stopping at 85°</b> · bedroom <b>21.3°</b> 45 % 🌀 on, night`);
  assert.equal(foldedLine([], machine(host())), "this machine <b>52.0°</b>", "the machine alone");
});

test("a room's name is text, not markup", () => {
  assert.equal(foldedLine([{ name: "<i>x</i>", temperature: 20 }], null), "&lt;i&gt;x&lt;/i&gt; <b>20.0°</b>");
});

test("the card reads her rooms' line and the host plugin's state, not the tuya plugin's", () => {
  assert.match(src, /const ROOMS = "rooms\.nina"/);
  assert.match(src, /e\.ev === "plugin" && e\.plugin === "host" && e\.event === "host_state"/);
  assert.doesNotMatch(src, /tuya_state/);
  const side = readFileSync(new URL("../www/nina/side.html", import.meta.url), "utf8");
  assert.match(side, /import "\.\/nina-sensors-card\.js";/);
  assert.match(side, /home\.cards\.push\(\["nina-sensors-card", \{\}\]\)/);
  assert.match(side, /x\[0\] === "nina-tuya-card"/, "an older tuya plugin's Home card is not shown beside hers");
});
