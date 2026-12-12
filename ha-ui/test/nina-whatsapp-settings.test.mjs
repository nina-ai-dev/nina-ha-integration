// node --test ha-ui/test/nina-whatsapp-settings.test.mjs — one WhatsApp settings card on every Nina (the maintainer,
// 2026-12-09: "plugins should be the same on host and on the Android, so the cards should be the same"): the
// communication plugin's own card (nina-communication-card) on her Settings, a desktop's and a phone's (Nina Pocket
// bundles this www/nina); her built-in nina-whatsapp-card retired from her own pages, kept defined only for a 0.2.x
// plugin that names it and for the plugins' modules that wait for it. Her WhatsApp screen card (nina-chat-card) stays.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const side = readFileSync(new URL("../www/nina/side.html", import.meta.url), "utf8");
const cards = readFileSync(new URL("../www/nina/nina-cards.js", import.meta.url), "utf8");

test("her own Settings pages name no WhatsApp card: it comes with the communication plugin, as its own", () => {
  assert.doesNotMatch(side, /\["nina-whatsapp-card"/, "not on her settings page, nor on the one before plugins");
  assert.match(side, /theirSettings\.push\(\.\.\.\(c\.settings \|\| \[\]\)\.map\(/, "a plugin's settings cards gathered (each with its plugin's name)");
  assert.match(side, /\.\.\.theirSettings, p\.cards\[p\.cards\.length - 1\]/, "and put on her Settings");
});

test("the retired card is out of the card picker, still defined for older plugins and modules", () => {
  assert.doesNotMatch(cards, /type: "nina-whatsapp-card"/);
  assert.match(cards, /customElements\.define\("nina-whatsapp-card", NinaWhatsAppCard\)/);
  assert.match(cards, /RETIRED/);
});

test("her WhatsApp screen card stays, and her setup's link and the screen card still hear wa_status", () => {
  assert.match(cards, /customElements\.define\("nina-chat-card", NinaChatCard\)/);
  assert.match(side, /\["nina-chat-card", \{ all: true/);
  assert.equal((cards.match(/e\.ev === "wa_status"/g) || []).length, 3, "the screen card, the retired card, her setup's QR");
});
