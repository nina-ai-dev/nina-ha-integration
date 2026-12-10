// Nina's card (acasa ha-ui, 2026-11-24): Nina herself on the dashboard. Her state from her panel
// (fsttm-live's web plugin, :8770): awake or asleep, listening, thinking, speaking, the floor; the
// mic and her voice, on and off (POST /api/prefs); the conversation as it happens (the event
// stream), as chat bubbles. The bubbles take assist-chat-display's theme variables, so one theme
// styles both. Config: panel (default: this host, port 8770; on https, from the tailnet: this host, 443), max_messages (20), message_max_age
// (s, 300; 0 keeps them), height (a CSS height: the card's, e.g. calc(100vh - 32px) on the panel),
// face (the folder of one persona's frames, or "" for none), personas (the folders' names under
// /local/nina/personas). Which one: ?persona=NAME in the address, else Nina's own (her temperament's
// mood: Home Assistant's sensor.nina_persona, nina-live's persona package), crossfaded when it
// changes; without her, the day's by the date.
//
// Her face (2026-11-24, the user: a talking head, cheap; Claudia's look): five frames drawn as edits
// of one portrait and composited so they differ only at the mouth and the eyes (nina-live
// design/tools/sprites.py). The base never leaves; a mouth or blink frame fades in over it and out
// again, so the crossfades melt instead of ghosting. While she speaks her mouth cycles at random
// (no lip sync), she blinks every few seconds, sways and breathes (a CSS transform); asleep, her
// eyes stay closed; after a reply she may smile. Nothing is computed but a timer and an opacity.
//
// Depth parallax (parallax: true, the default): with WebGL, one shader draws the frames with their
// crossfade weights and shifts each pixel by the persona's depth map (Depth Anything, made once:
// nina-live design/tools/depth.py) along a slow drift, so her head seems to turn a little. It
// measures itself: under 20 frames a second for three seconds (a Pi whose Firefox has no GPU), it
// gives way to the CSS version. Where she looks: a person's direction (viewer, default
// sensor.nina_viewer: its state the angle in degrees, 0 ahead, + to the right as one faces the
// screen; attributes distance in m and elevation in degrees; or window.__ninaHub.look({angle,
// distance, elevation}) from any source, e.g. the panel's radar): fresh (10 s) and she awake, her
// head turns towards them and the idle drift calms. 30 frames a second while she listens or speaks, 15 while she is
// awake and quiet; asleep, her eyes settle closed and drawing stops (no script runs) until she
// wakes; none while the page is hidden. (On the Pi 4, 30 a second cost Firefox ~43% of a core.)
// still (her settings' still: a machine's nina.yaml screen.still, or her Settings' switch; or the card's config): asleep, nothing on her face moves at all — the CSS sway is paused where it
// is and she does not look up for someone the radar sees in reach — so a screen left lit repaints nothing while
// she sleeps (the user, 2026-12-08: pero's Pi 4, the CSS face swaying asleep: Firefox 16% of a core, a page flip
// every frame, 23% iowait, the Pi at 75-80 C). She moves again the moment she wakes.
// One hub per page load: one connection to her panel, one conversation, shared by every Nina card
// (each page of the dashboard has its own card: the conversation goes on as the page changes).
// The card's own folder (Home Assistant's /local/nina/, or Nina's panel's /nina/): the personas are there.
const INFO_MS = 10 * 60000; // an answer's card (a search, the weather, the agenda): its glyph for ten minutes, then gone (the user, 2026-12-09)
import { SCROLL } from "./nina-ui.js"; // her thin scrollbar, as every card's
const EXPAND = import(new URL(`nina-expand.js?v=m${Math.floor(Date.now() / 60000)}`, import.meta.url)); // a card opened large (its own version: fresh each minute, like nina-boot's)
// one event stream to her panel per page, shared by all of Nina's modules (a browser keeps six
// connections to a host: a stream each, on two pages, left none for her panel's other requests)
import { hub, remote } from "./nina-presenter.js";
import { youTube, mediaElements } from "./nina-hush.js";
const ASSETS = new URL(".", import.meta.url).pathname;
// FIRST_FACE_MS: how long her first face waits for her mood (or a stand-in) before the one kept on this screen
const FIRST_FACE_MS = 8000;
// FACE_HOLD_MS: how long a face just put up stays before her mood swaps it (swap)
const FACE_HOLD_MS = 4000;

class NinaCard extends HTMLElement {
  // what is shown over her face: the presenter's (hub.screen) for her screen's card (config shared), so a card made again
  // shows it again; a card of its own (a Home Assistant dashboard's, one opened large) keeps its own
  get guests() { return this.c?.shared ? hub.screen.guests : this._guests; }
  set guests(v) { if (this.c?.shared) hub.screen.guests = v || {}; else this._guests = v; }
  get openGuest() { return this.c?.shared ? hub.screen.openGuest : this._openGuest; }
  set openGuest(v) { if (this.c?.shared) hub.screen.openGuest = v; else this._openGuest = v; }
  get stg() { return this.c?.shared ? hub.screen.stg : this._stg; }
  set stg(v) { if (this.c?.shared) hub.screen.stg = v; else this._stg = v; }
  setConfig(c) {
    this.toggleAttribute("lite", !!c.lite); // a small device: no blur over her face
    this.c = Object.assign({ max_messages: 20, message_max_age: 300 }, c || {});
    this.panel = this.c.panel || (globalThis.NINA_PANEL || (location.protocol === "https:" ? `https://${location.hostname}` : `http://${location.hostname}:8770`));
    if (!this.root) {
      this.root = this.attachShadow({ mode: "open" });
      this.root.innerHTML = `
<style>
  :host { display: block; }
  ha-card { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; height: 100%; box-sizing: border-box;
            position: relative; overflow: hidden; }
  ha-card > :not(.face) { position: relative; z-index: 1; }
  .face { position: absolute; inset: 0; z-index: 0; overflow: hidden; background: #d8d4cc; }
  .face[hidden] { display: none; }
  .rig { position: absolute; inset: 0; transform-origin: 50% 62%; will-change: transform;
         animation: sway 9s ease-in-out infinite; transition: rotate .8s ease; }
  .rig.slow { animation-duration: 16s; }
  :host([still]) .rig.slow { animation-play-state: paused; } /* still: asleep, the sway stops where it is */
  .rig.fast { animation-duration: 6s; }
  .rig.lean { rotate: 1.2deg; }
  .rig img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 35%;
             opacity: 0; transition: opacity 70ms linear; }
  .rig img.base, .rig img.on { opacity: 1; }
  .rig.gl { animation: none; rotate: none; }
  .rig.gl img { display: none; }
  .rig canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  ha-card > .guest { position: absolute; left: 12px; right: 12px; bottom: 76px; height: min(440px, 50%); z-index: 4; border-radius: 22px;
                     overflow: hidden; border: 1px solid rgba(233,221,211,.18); box-shadow: 0 12px 40px rgba(0,0,0,.5); background: #14100e; }
  ha-card > .guest[hidden] { display: none; }
  .gimgs img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 1.2s ease; }
  .gimgs img.on { opacity: 1; }
  .gshade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(20,16,14,.6) 0%, rgba(20,16,14,.15) 45%, rgba(20,16,14,.8) 100%); }
  .gin { position: absolute; inset: 0; padding: 16px; box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; color: #e9ddd3; }
  .ghead { display: flex; align-items: center; gap: 10px; }
  .gicon { width: 26px; height: 26px; color: #e9ddd3; } .gicon svg { width: 26px; height: 26px; }
  .gwho { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; text-shadow: 0 1px 3px rgba(0,0,0,.6); }
  .gtitle { font-size: 1.1em; font-weight: 600; } .gsub { font-size: .85em; opacity: .9; }
  .gbtn { width: 44px; height: 44px; border-radius: 50%; border: 0; padding: 0; background: rgba(20,16,14,.55); color: #e9ddd3;
          display: flex; align-items: center; justify-content: center; cursor: pointer; }
  .gbody { margin-top: auto; display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  /* her words longer than the card: they scroll (the user, 2026-12-09: a search's card cut its answer off) */
  .gpanel { background: #d97757; color: #fff; border-radius: 16px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; }
  .gpanel .k { font-size: .8em; opacity: .9; } .gpanel .v { font-size: 1.15em; font-weight: 600; }
  .gbar { background: rgba(20,16,14,.78); border-radius: 999px; height: 56px; padding: 0 6px 0 14px; display: flex; align-items: center; gap: 6px; }
  .gbar .t { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .gbar button { width: 44px; height: 44px; border-radius: 50%; border: 0; background: transparent; color: #e9ddd3; display: flex; align-items: center; justify-content: center; cursor: pointer; }
  .gbar button.main { background: #d97757; color: #fff; }
  .gcap { font-size: 1.05em; line-height: 1.4; text-shadow: 0 1px 3px rgba(0,0,0,.8); }
  /* the weather's card: her words, then the forecast graph (nina-weather.js) under them, taller (the user, 2026-12-02) */
  ha-card > .guest.graph { top: 56px; height: auto; } /* from under her header to above her line: the graph as large as it can be */
  .guest.graph .gbody { margin-top: 0; flex: 1; min-height: 0; }
  /* the radio's card: her Radio card itself (nina-domain-card, bare) in this frame, its stations scrolling */
  .guest.wide .gbody { margin-top: 0; flex: 1; min-height: 0; overflow-x: hidden; overflow-y: auto; }
  .guest.graph .ggraph { flex: 1; min-height: 0; overflow: auto; border-radius: 14px; }
  ${SCROLL()}
  .gnote { font-size: .8em; opacity: .85; text-shadow: 0 1px 3px rgba(0,0,0,.7); }
  ha-card > .stage { position: absolute; left: 12px; right: 12px; bottom: 76px; height: min(440px, 50%); z-index: 4; border-radius: 22px;
                     overflow: hidden; border: 1px solid rgba(233,221,211,.18); box-shadow: 0 12px 40px rgba(0,0,0,.5); background: #000; }
  ha-card > .stage[hidden] { display: block; visibility: hidden; left: -9999px; right: auto; width: 320px; } /* docked: out of sight, its video playing on */
  ha-card > .stage.full:not([hidden]), .stage:fullscreen { left: 0; right: 0; top: 0; bottom: 0; width: auto; height: auto; border-radius: 0; border: 0; z-index: 9; }
  .sbody { position: absolute; left: 0; right: 0; top: 0; bottom: 60px; }
  .sbody iframe { width: 100%; height: 100%; border: 0; display: block; }
  .sbody img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; opacity: 0; transition: opacity 1.2s ease; }
  .sbody img.on { opacity: 1; }
  .shead { position: absolute; left: 0; right: 0; top: 0; padding: 12px 12px 18px 16px; display: flex; align-items: center; gap: 10px; color: #e9ddd3;
           background: linear-gradient(to bottom, rgba(20,16,14,.75), transparent); }
  .sctl { position: absolute; left: 0; right: 0; bottom: 0; height: 60px; padding: 0 14px; display: flex; align-items: center; gap: 8px; background: #14100e; color: #e9ddd3; }
  .sctl button { width: 44px; height: 44px; border-radius: 50%; border: 0; padding: 0; background: rgba(233,221,211,.12); color: #e9ddd3; display: flex; align-items: center; justify-content: center; cursor: pointer; }
  .sctl button.main { background: #d97757; color: #fff; }
  .sctl button.sadd { width: auto; border-radius: 22px; padding: 0 14px 0 10px; gap: 6px; font: inherit; font-size: .9em; }
  .sctl button[hidden], .sctl .sform[hidden] { display: none; }
  .sctl .sform { display: flex; align-items: center; gap: 6px; }
  .sctl .salbum { width: 13em; height: 36px; padding: 0 12px; border-radius: 18px; border: 1px solid rgba(233,221,211,.3);
    background: rgba(233,221,211,.08); color: inherit; font: inherit; font-size: .9em; }
  .sctl .sform button { width: auto; border-radius: 18px; padding: 0 12px; height: 36px; font: inherit; font-size: .9em; }
  .sctl .sform .sgo { background: #d97757; color: #fff; }
  .scount { margin-left: auto; font-size: .8em; opacity: .75; font-variant-numeric: tabular-nums; }
  @media (orientation: landscape) and (min-width: 700px) { /* the tablet on its side: the stage in the right half, Nina on the left */
    :host(:not([portrait])) ha-card > .stage:not([hidden]) { left: 50%; right: 12px; top: 76px; bottom: 76px; height: auto; } }
  /* a tool's card (the radio, a timer, a search) stays across her lower half, left to right with its margins, whatever the
     window's shape (the user, 2026-12-09: landscape put it in a narrow strip over her, on a host shown upright) */
  ha-card > .dock { position: absolute; right: 0; top: 22%; z-index: 4; display: flex; flex-direction: column; gap: 8px; }
  .tab { width: 60px; height: 68px; padding: 0; background: rgba(20,16,14,.86); border: 1px solid rgba(233,221,211,.18); border-right: 0;
         border-radius: 16px 0 0 16px; color: #e9ddd3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; font: inherit; font-size: 11px; cursor: pointer; }
  .tab svg { width: 24px; height: 24px; color: #d97757; }
  .scenebox { position: absolute; inset: 0; opacity: 0; transition: opacity 1s ease; pointer-events: none; }
  .scenebox.on { opacity: 1; }
  .scenebox img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 35%; opacity: 0; transition: opacity 1.2s ease; }
  .scenebox img.on { opacity: 1; }
  .rig img.eyes { transition-duration: 110ms; }
  .rig img.smile { transition-duration: 400ms; }
  @keyframes sway {
    0%, 100% { transform: translate(0, 0) rotate(0deg) scale(1.04); }
    25% { transform: translate(-3px, 1px) rotate(-.6deg) scale(1.046); }
    50% { transform: translate(1px, -2px) rotate(.3deg) scale(1.04); }
    75% { transform: translate(3px, 0) rotate(.7deg) scale(1.044); } }
  .face::after { content: ""; position: absolute; inset: 0;
                 background: linear-gradient(to bottom, rgba(20,16,14,.55) 0, transparent 18%, transparent 55%, rgba(20,16,14,.6) 100%); }
  .credit { position: absolute; left: 10px; bottom: 6px; z-index: 1; font-size: 10px; letter-spacing: .02em;
            color: rgba(255,255,255,.55); }
  .face:not([hidden]) ~ .top .name, .face:not([hidden]) ~ .top .state { color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.6); }
  .face:not([hidden]) ~ .chat { justify-content: flex-end;
         -webkit-mask-image: linear-gradient(transparent 0, #000 35%); mask-image: linear-gradient(transparent 0, #000 35%); }
  .face:not([hidden]) ~ .chat .b { backdrop-filter: blur(6px); }
  .face:not([hidden]) ~ .chat .user { background: rgba(59, 110, 165, .62); background: color-mix(in srgb, var(--assist-chat-display-user-bubble-background, #3b6ea5) 62%, transparent); }
  .face:not([hidden]) ~ .chat .nina { background: rgba(60, 60, 60, .66); background: color-mix(in srgb, var(--assist-chat-display-assistant-bubble-background, var(--primary-color)) 66%, transparent); }
  .face:not([hidden]) ~ .chat .note { color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.7); }
  /* Firefox (the tablet's kiosk, pero 2026-11-26): its renderer painted the blurred bubbles over a card
     expanded above the page (nina-expand) and the stage; no blur there, the bubbles nearly opaque */
  :host([gecko]) .chat .b, :host([gecko]) .say input, :host([lite]) .chat .b, :host([lite]) .say input { backdrop-filter: none !important; } /* lite: no blur over her face (each of her frames re-blurs it: a small GPU) */
  :host([gecko]) .face:not([hidden]) ~ .chat .user { background: rgb(53, 99, 149); background: color-mix(in srgb, var(--assist-chat-display-user-bubble-background, #3b6ea5) 90%, #000); }
  :host([gecko]) .face:not([hidden]) ~ .chat .nina { background: rgb(40, 40, 40); background: color-mix(in srgb, var(--assist-chat-display-assistant-bubble-background, var(--primary-color)) 90%, #000); }
  .face:not([hidden]) ~ .hint { margin: auto 0 18px; color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.7); }
  .top { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; row-gap: 6px; } /* narrow (a tablet's half): her buttons go under her name */
  .orb { width: 42px; height: 42px; border-radius: 50%; flex: none;
         background: radial-gradient(circle at 35% 35%, var(--nina-orb-light, #ffd9a8), var(--nina-orb, #c96f2e));
         box-shadow: 0 0 0 0 var(--nina-orb, #c96f2e); transition: filter .4s, box-shadow .4s; }
  .orb.asleep { filter: grayscale(.8) brightness(.55); }
  .orb.hearing { box-shadow: 0 0 0 6px rgba(201, 111, 46, .35); box-shadow: 0 0 0 6px color-mix(in srgb, var(--nina-orb, #c96f2e) 35%, transparent); }
  .orb.speaking { animation: breathe 1.2s ease-in-out infinite; }
  @keyframes breathe { 50% { box-shadow: 0 0 0 10px rgba(201, 111, 46, .25); box-shadow: 0 0 0 10px color-mix(in srgb, var(--nina-orb, #c96f2e) 25%, transparent); } }
  .who { flex: 1; min-width: 0; }
  .name { font-size: 1.25em; font-weight: 500; color: var(--primary-text-color); }
  .state { color: var(--secondary-text-color); font-size: .9em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } /* one line, a long note cut with … (its whole text its title) */
  .state.cloud::after { content: ""; display: inline-block; width: 1.05em; height: .75em; margin-left: .4em; vertical-align: -.05em; opacity: .8;
    background: currentColor; -webkit-mask: var(--nina-cloud) center / contain no-repeat; mask: var(--nina-cloud) center / contain no-repeat;
    --nina-cloud: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 3 24 18'%3E%3Cpath d='M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14a6 6 0 0 0 6 6h13a5 5 0 0 0 5-5c0-2.64-2.05-4.78-4.65-4.96Z'/%3E%3C/svg%3E"); }
  .toggles { display: flex; gap: 8px; flex-wrap: wrap; margin-left: auto; }
  /* fallbacks: on her own screen (shell.html) there is no Home Assistant theme, and the buttons had no
     background at all: on or off could not be told (the user, 2026-11-26) */
  button { border: 0; border-radius: 999px; padding: 8px 14px; font: inherit; cursor: pointer;
           background: var(--secondary-background-color, rgba(255,255,255,.14)); color: var(--secondary-text-color, rgba(255,255,255,.72));
           box-shadow: 0 1px 3px rgba(0,0,0,.35); }
  button.on { background: var(--primary-color, #d97757); color: var(--text-primary-color, #fff); }
  button:disabled { opacity: .35; cursor: default; }
  button.home, button.ha, button.gear, button.turn { padding: 6px 8px; line-height: 1; }
  /* Nina Pocket's QR code (the maintainer, 2026-12-07): a small button between the mic and her voice; tapped, the code
     to its install page (nina-ai-dev.github.io/pocket), large enough for a phone's camera across a table */
  button.getapp { padding: 6px 8px; line-height: 1; }
  .qrpop { position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center;
           background: rgba(0,0,0,.55); cursor: pointer; }
  .qrpop[hidden] { display: none; }
  .qrpop .box { background: #fff; color: #222; border-radius: 16px; padding: 18px 18px 12px; text-align: center;
                box-shadow: 0 6px 30px rgba(0,0,0,.5); max-width: 90vw; }
  .qrpop img { width: min(62vmin, 340px); height: auto; image-rendering: pixelated; display: block; margin: 0 auto 10px; }
  .qrpop .t { font-weight: 600; font-size: 1.05em; }
  .qrpop .u { font-size: .85em; color: #555; margin-top: 2px; }
  .flag { display: inline-block; margin-left: 6px; padding: 1px 8px; border-radius: 999px; font-size: .7em; font-weight: 600;
          background: #d97757; color: #fff; cursor: pointer; vertical-align: middle; text-shadow: none; }
  .flag.quiet { background: rgba(255,255,255,.18); font-weight: 400; }
  .chat { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: var(--assist-chat-display-gap, 8px);
          font-size: var(--assist-chat-display-font-size, 16px); min-height: 80px; }
  .b { max-width: 82%; padding: var(--assist-chat-display-padding, 8px) 12px; border-radius: var(--assist-chat-display-radius, 20px);
       line-height: 1.35; white-space: pre-wrap; }
  .user { align-self: flex-end; background: var(--assist-chat-display-user-bubble-background, var(--blue-color, #3b6ea5));
          color: var(--assist-chat-display-user-bubble-color, #fff); }
  .nina { align-self: flex-start; background: var(--assist-chat-display-assistant-bubble-background, var(--primary-color));
          color: var(--assist-chat-display-assistant-bubble-color, #fff); }
  .b .seg.live { opacity: .62; font-style: italic; }       /* progressive recognition: words still forming */
  .b .cut { display: inline-block; width: 1px; height: .9em; margin: 0 7px; vertical-align: -1px; background: currentColor; opacity: .45; } /* an utterance split (FSTTM) */
  .b.live { opacity: .92; }
  .b.listening { align-self: flex-end; padding: 6px 12px; background: rgba(59,110,165,.45); color: #fff; letter-spacing: 3px; }
  .b.listening::after { content: "•••"; animation: ninadots 1.2s infinite steps(4); }
  @keyframes ninadots { 0% { clip-path: inset(0 100% 0 0); } 100% { clip-path: inset(0 0 0 0); } }
  .user.aside { opacity: .55; font-style: italic; }
  .note { align-self: center; background: transparent; color: var(--secondary-text-color); font-style: italic; font-size: .9em; }
  .off { color: var(--secondary-text-color); font-size: .85em; text-align: center; }
  .hint { margin: auto; color: var(--secondary-text-color); text-align: center; line-height: 1.6; opacity: .8; }
  .chat:not(:empty) + .hint { display: none; }
  .pick { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); z-index: 6; /* over the slideshow (4): its Add photos opens it */ text-align: center;
          background: rgba(0,0,0,.72); color: #fff; padding: 14px; border-radius: 14px; width: min(86%, 280px); box-sizing: border-box; }
  .pick[hidden] { display: none; }
  .pick img { width: 220px; height: 220px; background: #fff; padding: 10px; border-radius: 12px; display: block; margin: 0 auto 8px; }
  .pickn { font-size: .92em; line-height: 1.35; }
  .pickx { margin-top: 8px; font: inherit; font-size: .85em; padding: 4px 14px; border-radius: 14px; border: 1px solid rgba(255,255,255,.5);
    background: rgba(0,0,0,.35); color: inherit; cursor: pointer; }
  .say { display: flex; gap: 8px; } .say[hidden] { display: none; }  /* typed to her (remote: away from her mic) */
  .say input { flex: 1; min-width: 0; font: inherit; color: #fff; background: rgba(0,0,0,.45); border: 1px solid rgba(255,255,255,.25);
               border-radius: 999px; padding: 9px 14px; backdrop-filter: blur(6px); }
  .say button { border: 0; border-radius: 999px; padding: 0 16px; background: var(--primary-color, #d97757); color: #fff; font: inherit; cursor: pointer; }
</style>
<ha-card>
  <div class="face" hidden><div class="rig"></div><div class="scenebox"></div></div>
  <div class="guest" hidden><div class="gimgs"></div><div class="gshade"></div>
    <div class="gin"><div class="ghead"><span class="gicon"></span><div class="gwho"><span class="gtitle"></span><span class="gsub"></span></div>
      <button class="gbtn gdock" title="To the edge" aria-label="Minimize to the edge"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>
      <button class="gbtn gclose" title="Close" aria-label="Close"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <div class="gbody"></div><div class="gnote"></div></div></div>
  <div class="stage" hidden><div class="sbody"></div>
    <div class="shead"><span class="gicon"></span><div class="gwho"><span class="gtitle"></span><span class="gsub"></span></div>
      <button class="gbtn sfull" title="Full screen" aria-label="Full screen"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
      <button class="gbtn sdock" title="To the edge" aria-label="Minimize to the edge"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>
      <button class="gbtn sclose" title="Close" aria-label="Close"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="sctl"><button data-f="prev" title="Previous" aria-label="Previous"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button>
      <button class="main" data-f="play" title="Play or pause" aria-label="Play or pause"></button>
      <button data-f="next" title="Next" aria-label="Next"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg></button>
      <button class="sadd" hidden title="Add photos: pick them in Google Photos with your phone, she copies them here" aria-label="Add photos"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Add photos</span></button>
      <span class="sform" hidden><input class="salbum" type="text" placeholder="album, e.g. New Year" aria-label="the album the photos go to" enterkeyhint="go"><button class="sgo" title="Open the picker for this album">Pick</button><button class="sno" title="Cancel" aria-label="Cancel">✕</button></span>
      <span class="scount"></span></div></div>
  <div class="dock"></div>
  <div class="top"><div class="orb asleep"></div>
    <div class="who"><div class="name"> <span class="flag" hidden></span></div><div class="state">…</div></div>
    <div class="toggles"><button data-p="mic">mic</button><button class="getapp" title="Nina on your phone: scan the code" aria-label="Nina on your phone"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v.01M14 21h.01M17.5 21H21v-3.5M17.5 17.5h.01"/></svg></button><button data-p="voice">voice</button><button class="home" title="Home" aria-label="Home" style="display:none"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block"><path d="M3 11l9-7 9 7M5 10v10h14V10"/><path d="M12 17.5l-2.3-2.2a1.4 1.4 0 0 1 2.3-1.7 1.4 1.4 0 0 1 2.3 1.7z"/></svg></button><button class="ha" title="Home Assistant: add and configure devices" aria-label="Home Assistant"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block"><path d="M3 11l9-7 9 7M5 10v10h14V10"/><circle cx="12" cy="12.5" r="1.3"/><circle cx="9" cy="15.5" r="1"/><circle cx="15" cy="14.5" r="1"/><path d="M12 13.8V20M12 18l-2.2-1.7M12 17.2l2.2-1.9"/></svg></button><button class="turn" style="display:none"></button><button class="gear" title="Her settings" aria-label="Her settings" style="display:none"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button><button class="addph" title="Add photos: Google Photos' picker, into her album" style="display:none">photos</button><button class="radiost on" title="Stop the radio" style="display:none">■ radio</button></div></div>
  <div class="pick" hidden><img alt="QR code: open Google Photos' picker"><div class="pickn"></div><button class="pickx" title="close the picker: nothing is added">Close</button></div>
  <div class="chat"></div>
  <div class="hint">Say “Nina”, or tap the mic.</div>
  <form class="say" hidden><input placeholder="Write to Nina…" enterkeyhint="send" autocomplete="off"><button>Send</button></form>
  <div class="credit" hidden>Claudia by anabology · AI-generated</div>
</ha-card>`;
      // her first face waits for who she is now (her mood's look, or a stand-in), so the page does not show one face and
      // then another (the user, 2026-12-06: "first default look loaded and then after recalculation another"): at once
      // when it is known, else when it comes (render), else after FIRST_FACE_MS with the face kept on this screen
      if (this.faceKnown()) setTimeout(() => this.face(), 0);
      else this.faceWait = setTimeout(() => { this.faceWait = null; if (!this.persona) this.face(); }, FIRST_FACE_MS);
      if (this.c.input) { // config input: true (her screen, remote): a line typed to her, as if said
        const f = this.root.querySelector(".say"), i = f.querySelector("input");
        f.hidden = false;
        this.root.querySelector(".hint").textContent = "Write to her below.";
        f.addEventListener("submit", (e) => {
          e.preventDefault();
          const t = i.value.trim();
          if (!t) return;
          i.value = "";
          this.api("/api/do", { action: "type", arg: t }).catch(() => {});
        });
      }
      if (this.c.height) this.root.querySelector("ha-card").style.height = this.c.height;
      this.root.querySelectorAll("button[data-p]").forEach((b) =>
        b.addEventListener("click", async () => {
          const was = window.NinaApp ? window.NinaApp.get(b.dataset.p) : !!hub.prefs?.[b.dataset.p];
          this.toggle(b.dataset.p);
          if (was) return; // turned off: nothing to open
          // on a Home Assistant dashboard (not her own screen, not opened large already): the mic brings
          // her card up large, the conversation readable while you talk (the user, 2026-11-25)
          if (b.dataset.p === "mic" && !this.c.expanded && !window.__ninaShell && !location.pathname.startsWith("/nina-")) {
            const { expand, card } = await EXPAND;
            expand(card("nina-card", { ...this.c, expanded: true, height: "min(86vh, 640px)" }));
          }
        }));
      // ⌂: Home Assistant's full interface (on Nina's own screen its mode; on a Home Assistant
      // dashboard, its default dashboard, the sidebar there leads back to hers)
      // ⚑: what surprised her (asked as if typed: she answers with the explain tool's SURPRISES)
      this.root.querySelector(".flag").addEventListener("click", () =>
        this.api("/api/do", { action: "type", arg: "What surprised you?" }).catch(() => {}));
      { // her orb, her wake indicator: a click or a tap wakes her, as someone stepping up does (the user, 2026-12-05:
        // it opened a second Nina card, not wanted); she sleeps again if nobody speaks to her
        const orb = this.root.querySelector(".orb");
        orb.style.cursor = "pointer"; orb.title = "Wake Nina";
        orb.setAttribute("role", "button"); orb.setAttribute("aria-label", "Wake Nina"); orb.tabIndex = 0;
        const wake = () => this.api("/api/do", { action: "wake", arg: "" }).catch(() => this.state("her panel is not reachable"));
        orb.addEventListener("click", wake);
        orb.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); wake(); } });
      }
      if (window.NinaApp) { // her app: no Home Assistant; the same button opens her own settings (the shell's other mode: side.html)
        const b = this.root.querySelector("button.ha");
        if (window.__ninaShell || this.c.shared) { this.turnButton(); b.before(this.root.querySelector("button.turn")); } // the layout's switch, before her settings' gear
        b.title = "Her settings"; b.setAttribute("aria-label", "Her settings");
        b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
      } else if (this.c.home === false) this.root.querySelector("button.ha").style.display = "none"; // no Home Assistant here
      else if (this.c.gear) { // her screen in a browser (her shell's config: gear): the gear for her settings, as in her app; Home Assistant's
        // button is a tab on her pages now (side.html, only with its plugin in; the user, 2026-12-05), not here
        const gear = this.root.querySelector("button.gear"), ha = this.root.querySelector("button.ha");
        gear.style.display = "";
        this.turnButton();
        // her settings: beside her pages (landscape), their Settings page on the right, as its tab; upright, the whole screen
        // (the user, 2026-12-03)
        gear.addEventListener("click", () => { const sh = window.__ninaShell; if (sh?.faceStage === false && sh.openPage?.("settings")) return; sh?.mode("settings"); });
        ha.style.display = "none";
      }
      { // the guest card's own controls (the layer works in her app, or with config guests: true)
        const gq = (s) => this.root.querySelector(s);
        gq(".guest").addEventListener("click", () => this.guestTouch());
        let lastUse = 0; // used (a pointer moving over it, a scroll, a touch): its time starts again (the user, 2026-12-02)
        for (const t of ["pointermove", "pointerdown", "wheel", "touchstart"]) gq(".guest").addEventListener(t, () => {
          if (Date.now() - lastUse < 1000) return; lastUse = Date.now(); this.guestTouch();
        }, { passive: true, capture: true });
        gq(".gdock").addEventListener("click", (ev) => { ev.stopPropagation(); this.guestMin(); });
        gq(".gclose").addEventListener("click", (ev) => { // ×: closed; the radio stops with it (a Clock timer cannot be cancelled from here: its tab stays)
          ev.stopPropagation();
          const k = this.openGuest;
          if (k === "music") { this.stopRadio(); this.guestEnd("music"); }
          else if (this.guests?.[k]?.kind === "info") this.guestEnd(k); // a tool's card: closed, no glyph
          else this.guestMin();
        });
      }
      { // the stage's own controls (videos, photos): ⏮ ⏸ ▶ ⏭, to the edge, ×
        const sq = (x) => this.root.querySelector(x);
        sq(".sdock").addEventListener("click", () => this.stageMin());
        sq(".sfull").addEventListener("click", () => this.stageFull(!this.stg?.full));
        document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && this.stg?.full) this.stageFull(false); }); // Esc
        sq(".sclose").addEventListener("click", () => this.stageEnd());
        this.root.querySelectorAll(".sctl button[data-f]").forEach((b) => b.addEventListener("click", () => this.stageAct(b.dataset.f)));
        // Add photos on the gallery, after its controls (the user, 2026-12-07: the natural place to share photos, not
        // her settings): Google Photos' picker for the album shown; its QR comes over the slideshow (.pick)
        // The album they go to first (the user, 2026-12-07: a collection, "New Year", not mixed with the rest, and
        // later shown by name: "Nina, show the New Year photos"): the one shown, or another typed (made if new)
        { const add = this.root.querySelector(".sctl .sadd"), form = this.root.querySelector(".sctl .sform"),
            name = form.querySelector(".salbum");
          const close = () => { form.hidden = true; add.hidden = this.stg?.what !== "photos"; };
          const go = () => {
            const album = name.value.trim() || this.stg?.o?.album || "";
            close();
            this.api("/api/do", { action: "pick_photos", arg: album })
              .then((r) => { if (r?.error) this.state("no picker: " + r.error); else this.state(`opening the photo picker for ${album || "Nina's gallery"}…`); })
              .catch(() => this.state("her panel is not reachable"));
          };
          add.addEventListener("click", () => {
            name.value = this.stg?.o?.album || "Nina's gallery"; add.hidden = true; form.hidden = false; name.focus(); name.select();
          });
          form.querySelector(".sgo").addEventListener("click", go);
          form.querySelector(".sno").addEventListener("click", close);
          name.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); else if (e.key === "Escape") close(); }); }
        let x0 = null; // a swipe right: to the edge
        sq(".stage").addEventListener("touchstart", (ev) => { x0 = ev.touches[0].clientX; }, { passive: true });
        sq(".stage").addEventListener("touchend", (ev) => { if (x0 !== null && ev.changedTouches[0].clientX - x0 > 80) this.stageMin(); x0 = null; });
      }
      if (window.NinaApp) // her app's radio: a stop button while it plays (even when she cannot answer)
        this.root.querySelector("button.radiost").addEventListener("click", () => { this.stopRadio(); setTimeout(() => this.showPrefs(), 300); });
      if (this.c.add_photos) { // config add_photos: Google Photos' picker into her album (its QR: photos_pick); not in her app's bar (the user, 2026-11-28: its own design later)
        const ph = this.root.querySelector("button.addph");
        ph.style.display = "";
        ph.addEventListener("click", () => this.api("/api/do", { action: "pick_photos", arg: "" })
          .then((r) => { if (r?.error) this.state("no picker: " + r.error); else this.state("opening the photo picker…"); })
          .catch(() => this.state("her panel is not reachable")));
      }
      // the picker's Close: its QR away without reloading the page (the user, 2026-12-07); she stops waiting for it
      this.root.querySelector(".pickx").addEventListener("click", () => {
        this.root.querySelector(".pick").hidden = true;
        this.api("/api/do", { action: "pick_photos_cancel", arg: "" }).catch(() => {});
      });
      { // Home: the right panel's Home tab, from wherever she is (another of her pages, her settings, Home Assistant full)
        // (the user, 2026-12-05: hard to come back from another card; the same icon as that tab)
        const home = this.root.querySelector("button.home");
        if (window.__ninaShell) {
          home.style.display = "";
          home.addEventListener("click", () => {
            const sh = window.__ninaShell;
            if (document.body.classList.contains("ha")) sh.mode("nina"); // her settings or Home Assistant full: her screen again
            sh.openPage?.("home");
          });
        }
      }
      { // Nina Pocket's QR code: not in her app itself (it is the app)
        const b = this.root.querySelector("button.getapp");
        if (window.NinaApp) b.style.display = "none";
        else b.addEventListener("click", () => this.showAppCode());
      }
      this.root.querySelector("button.ha").addEventListener("click", () =>
        window.NinaApp && window.__ninaShell?.faceStage === false && window.__ninaShell.openPage?.("settings") ? null : // her app's gear beside her pages: Settings on the right
        window.__ninaShell ? window.__ninaShell.mode("ha") : (history.pushState(null, "", "/lovelace"), // no reload: no splash
          window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }))));
      hub.start(this.panel);
      this.ticks = [setInterval(() => this.render(), 5000)];
      if (window.NinaApp) this.ticks.push(setInterval(() => this.musicFollow(), 2000));
      if (this.c.shared) setTimeout(() => this.restore()); // made again (her screen turned): what was shown, shown again
    }
  }
  connectedCallback() { if (/Firefox\//.test(navigator.userAgent)) this.setAttribute("gecko", ""); hub.cards.add(this); if (this.root) this.render(); this.animate(true); this.gl?.start(); }
  disconnectedCallback() {
    hub.cards.delete(this); this.animate(false); this.gl?.stop();
    if (this.c?.shared) { // gone for good (her screen turned: a new card takes over): its timers stop, what it showed stays in the presenter
      (this.ticks || []).forEach(clearInterval); clearTimeout(this.gIdle); clearInterval(this.gCount); clearInterval(this.gTick);
      (this.gSteps || []).forEach(clearTimeout); (this.sceneSteps || []).forEach(clearTimeout); clearTimeout(this.sceneEnd);
      clearInterval(this.stg?.hello); clearInterval(this.audioBeat); removeEventListener("resize", this.drawTurn || (() => {}));
    }
  }
  // turnButton: portrait ⇄ landscape (her shell's switch), beside the gear: in a browser and in her app (the user,
  // 2026-12-03: a tablet whose sensor would not turn it; the device turning overrides the choice)
  turnButton() {
    const turn = this.root.querySelector("button.turn"); // portrait ⇄ landscape, between ⌂ and the gear
    const drawTurn = () => {
      const up = window.__ninaShell?.upright?.();
      turn.title = up ? "Landscape: her pages beside her" : "Portrait: her screen alone"; turn.setAttribute("aria-label", turn.title);
      turn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true" style="display:block">${up
        ? '<rect x="3" y="7" width="18" height="11" rx="2"/>' : '<rect x="7" y="3" width="10" height="18" rx="2"/>'}</svg>`;
    };
    turn.style.display = ""; turn.addEventListener("click", () => window.__ninaShell?.turn?.());
    this.drawTurn = drawTurn; setTimeout(drawTurn); addEventListener("resize", drawTurn);
  }
  // restore: what the presenter says is shown, shown by this card (made again: her screen turned). Upright, the open card
  // over her face and the glyphs; beside her pages (landscape), nothing over her face: the presenter keeps it for later.
  restore() {
    const shell = window.__ninaShell, alone = shell ? shell.faceStage : true;
    if (!alone) { this.guestDock(); return; } // beside her pages: nothing over her face, the glyphs kept (the user, 2026-12-09: the radio's went when she turned)
    const s = hub.screen.stg;
    if (s) { hub.screen.stg = null; this.stageOpen(s.what, s.o || {}); if (s.min) this.stageMin(); }
    else if (hub.screen.openGuest && hub.screen.guests[hub.screen.openGuest]) this.guestOpen(hub.screen.openGuest);
    this.guestDock();
  }
  // face builds the frames' stack (the base, then the overlays).
  // faceKnown: whose face to put up first is known: who is here (her panel's personas) and, for Nina, her mood's look;
  // a face given by the config or the address needs neither. Nina's look alone is not enough: a stand-in may be here
  // (the user's phone, 2026-12-06: Nina's look at 4 s, then Solenne's face at 8 s).
  faceKnown() {
    if (this.c.face !== undefined || new URLSearchParams(location.search).get("persona")) return true;
    if (!hub.personas) return false;
    return !!(this.standIn() || hub.persona);
  }
  // standIn: the persona standing in for Nina now (her panel's personas event), with a face of its own; null: Nina.
  standIn() {
    const ps = hub.personas, p = ps?.list?.find((x) => x.name === ps.active);
    return p && p.stands_in && p.face ? p : null;
  }
  face(want) {
    let dir = this.c.face;
    const si = this.standIn(); // a stand-in: its one head (served by her panel), its credit; her moods' looks are Nina's
    if (dir === undefined && si && (!want || want === "@" + si.name)) {
      dir = `${this.panel}/personas/${encodeURIComponent(si.name)}/face`;
      this.persona = "@" + si.name; this.pinned = false;
      const cr = this.root.querySelector(".credit"); if (cr) cr.textContent = si.credit || `${si.said} · AI-generated`;
    } else if (dir === undefined && this.ninaCredit !== undefined) {
      const cr = this.root.querySelector(".credit"); if (cr) cr.textContent = this.ninaCredit;
    }
    if (this.ninaCredit === undefined) this.ninaCredit = this.root.querySelector(".credit")?.textContent || "";
    if (dir === undefined) {
      const names = this.c.personas || ["graphite", "contact", "inkblue", "booth", "snapshot", "sketch", "tinted", "porcelain"];
      const asked = new URLSearchParams(location.search).get("persona");
      const hers = this._hass?.states?.["sensor.nina_persona"]?.state;
      const d = new Date(), day = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
      // her look as she last told it on this screen (kept: a start shows her look of the moment, not a guess by the date
      // that was the same at every start that day, until her first evaluation arrives; the user, 2026-11-29)
      let kept = null; try { kept = localStorage.getItem("nina.persona"); } catch { /* no storage */ }
      const name = [asked, want, hub.persona, hers, kept].find((n) => names.includes(n)) || names[(day * 7 + d.getFullYear()) % names.length];
      this.persona = name; this.pinned = names.includes(asked); this.names = names;
      dir = `${ASSETS}personas/${name}`;
    }
    if (!dir) return;
    this.faceAt = Date.now(); // swap() keeps it up FACE_HOLD_MS
    const rig = this.root.querySelector(".rig");
    this.frames = {};
    for (const [name, cls] of [["neutral", "base"], ["talk-a", "mouth"], ["talk-b", "mouth"], ["smile", "smile"], ["blink", "eyes"]]) {
      const img = document.createElement("img");
      img.src = `${dir}/${name}.webp`; img.className = cls; img.alt = "";
      img.onerror = () => { img.remove(); delete this.frames[name]; }; // a persona without this frame yet
      rig.appendChild(img); this.frames[name] = img;
    }
    this.depth = new Image(); this.depth.src = `${dir}/depth.webp`;
    this.frames.neutral.onload = () => { this.root.querySelector(".face").hidden = false; this.root.querySelector(".credit").hidden = false; };
    this.target = {};
    if (this.isConnected) this.animate(true); // the mouth and the blinks (the card was attached before its frames)
    if (this.c.parallax !== false) Promise.all([...Object.values(this.frames), this.depth].map((i) => i.decode().catch(() => null)))
      .then(() => this.gl3d()).catch((e) => console.warn("nina-card: parallax off:", e));
  }
  // scene: her domain scene for a tool, a new persona or a surprise (scenes/scenes.json: the user's
  // Codex scenes), frame after frame over her face, then her face again. Only with scenes: true (or
  // ?scenes=1 in the address): off until they are reviewed (scenes.html).
  async scene(what) {
    const on = this.c.scenes === true || new URLSearchParams(location.search).get("scenes") === "1";
    if (!on || !this.frames) return;
    this.scenes ||= await fetch(`${ASSETS}scenes/scenes.json`).then((r) => r.json()).catch(() => null);
    const sc = this.scenes;
    const name = sc && (sc.tools[what] || sc.events[what]);
    const n = name && sc.frames[name];
    if (!n) return;
    const box = this.root.querySelector(".scenebox");
    clearTimeout(this.sceneEnd); (this.sceneSteps || []).forEach(clearTimeout);
    box.replaceChildren(...Array.from({ length: n }, (_, i) => { const im = document.createElement("img"); im.src = `${ASSETS}scenes/${name}/${i + 1}.webp`; im.alt = ""; return im; }));
    const imgs = [...box.children];
    box.classList.add("on");
    this.sceneSteps = imgs.map((im, i) => setTimeout(() => imgs.forEach((x) => x.classList.toggle("on", x === im)), 50 + i * sc.frame_seconds * 1000));
    this.sceneEnd = setTimeout(() => box.classList.remove("on"), Math.max(sc.show_seconds, n * sc.frame_seconds + 2) * 1000);
  }
  // ---- guests: the cards over her face in her app (the user's design, 2026-11-28) ----------------
  // A tool's card opens over her lower half with its scene (scenes.json: its frames once, held on the
  // last); a card with something running (the radio, a timer) docks to a still tab on the right edge
  // after 8 s untouched; one with nothing running closes after show_seconds. No animation but the
  // scene's crossfades when it opens; a tab is a still icon and a word (a timer's: its time left).
  async guest(e) {
    if (!window.NinaApp && !this.c.guests) return;
    const shell = window.__ninaShell; // her side page beside her (a desktop, a tablet on its side): it shows the tool, not a card over her face;
    const beside = shell && !shell.faceStage; // the card is kept (the presenter's), open, for the switch to show it upright
    this.scenes ||= await fetch(`${ASSETS}scenes/scenes.json`).then((r) => r.json()).catch(() => null);
    const sc = this.scenes || { tools: {}, frames: {}, frame_seconds: 2.5, show_seconds: 12 };
    const tablet = { radio: "music", alarm: "timers", timer: "timers" }; // her app's own tools
    const scene = tablet[e.name] || sc.tools[e.name];
    if (!scene || scene === "glow" || scene === "air") return; // light and ventilation: Home Assistant's own dashboards, no card of hers (the user, 2026-12-03)
    const kind = scene === "music" ? "music" : scene === "timers" ? "timers" : "info";
    const st = e.result?.status || "";
    if (st === "error" || st === "refused") return; // her words say why; nothing to show
    if (kind === "info" && scene === "weather" && this.stg?.what === "weather") return; // the graph is up: no card over it
    this.guests ||= {};
    if (kind === "music") {
      // her music rules (home_music: PLAY, SOMETHING, AGAIN, STOP, LOUDER, QUIETER) or the app's old radio tool (action)
      const verb = String(e.args?.intent || e.args?.action || "").toUpperCase();
      if (verb === "STOP") { this.guestEnd("music"); return; } // "I turn it off.": the card goes, no new one
      if (verb === "LOUDER" || verb === "QUIETER" || verb === "VOLUME") { if (this.guests.music) this.guestTouch(); return; }
      const name = String(e.result?.text || "").replace(/^playing\s+/i, "") || "the radio";
      this.lastStation = name;
      this.guests.music = { kind, scene, title: "Music", sub: "ask for a kind of music, a station, or “something”", station: name, at: Date.now() };
    } else if (kind === "timers") {
      let end = 0, label = e.args?.label || "";
      if (e.name === "alarm" && /^\d{1,2}:\d{2}$/.test(e.args?.time || "")) {
        const [h, m] = e.args.time.split(":").map(Number), d = new Date(); d.setHours(h, m, 0, 0);
        if (d <= new Date()) d.setDate(d.getDate() + 1); end = +d;
      } else if (+e.args?.minutes > 0) end = Date.now() + e.args.minutes * 60000;
      this.guests.timers = { kind, scene, title: e.name === "alarm" ? "Alarm" : "Timer", sub: label || (e.result?.text || ""), end, alarm: e.name === "alarm", at: Date.now() };
    } else {
      // each tool's card in a slot of its own (its scene's), docking to its glyph: the breadcrumbs of what was looked at
      // (the user, 2026-12-02); the weather's with the forecast graph under her words
      const key = scene;
      // her narrate tool's result is an instruction to her voice ("say only: Let me look at what I did"), never the card's
      // words (the Pixel, 2026-12-05: the card kept it, and her screen with it): its card waits for her explanation
      const asked = e.name === "narrate";
      this.guests[key] = { kind, scene, title: scene.charAt(0).toUpperCase() + scene.slice(1), sub: asked ? "what I did, and why" : "",
        text: asked ? "Looking at what I did…" : e.result?.text || "", at: Date.now(), asked,
        graph: scene === "weather", tool: e.name, args: e.args || {} }; // its tool: the page that shows it beside her
      if (beside) { // its page shows it beside her; a tool with no page of hers (a web search): its glyph, its card on a tap
        if (shell.pageFor?.(e.name, e.args || {}) !== false) this.openGuest = key;
        hub.saveScreen(); this.guestDock(); return;
      }
      this.guestOpen(key, sc);
      return;
    }
    if (beside) { this.guests[kind].tool = e.name; this.guests[kind].args = e.args || {}; hub.saveScreen(); return; }
    this.guestOpen(kind, sc);
  }
  // explained: her explanation (the explanation event, as soon as it is ready) on the card her narrate tool opened, when it is still there
  explained(text) {
    const g = this.guests?.explain;
    if (!g?.asked || Date.now() - g.at > 3 * 60 * 1000) return;
    g.text = text.trim();
    if (this.openGuest === "explain") { this.guestBody(); this.guestTouch(); }
    hub.saveScreen?.();
  }
  guestOpen(key, sc) {
    const shell = window.__ninaShell, g0 = this.guests?.[key];
    if (shell && !shell.faceStage && shell.openPage) { // beside her pages: its glyph brings its page up, not a card over her face
      // (the radio or a timer started upright has no tool of its own: their pages'); a tool with no page of hers (a web
      // search's news, the user 2026-12-09: "it doesn't expand in anything") opens its card over her face instead
      const tool = g0?.tool || { music: "home_music", timers: "home_timers" }[key];
      if (tool && shell.openPage(tool, g0?.args || {})) { this.openGuest = key; this.guestDock(); return; }
    }
    sc ||= this.scenes || { frames: {}, frame_seconds: 2.5, show_seconds: 12 };
    if (key === "stage") { this.stageShow(); return; }
    const g = this.guests[key], box = this.root.querySelector(".guest");
    if (this.stg && !this.stg.min) this.stageMin(); // one card over her face: the stage goes to its tab
    this.openGuest = key;
    const n = sc.frames[g.scene] || 1, imgs = this.root.querySelector(".gimgs");
    imgs.replaceChildren(...Array.from({ length: n }, (_, i) => { const im = document.createElement("img"); im.src = `${ASSETS}scenes/${g.scene}/${i + 1}.webp`; im.alt = ""; return im; }));
    const all = [...imgs.children];
    (this.gSteps || []).forEach(clearTimeout);
    this.gSteps = all.map((im, i) => setTimeout(() => all.forEach((x) => x.classList.toggle("on", x === im)), 50 + i * sc.frame_seconds * 1000)); // once, held on the last
    const icons = { music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l10-4"/><circle cx="8" cy="14" r="2.5"/><path d="M14 12h4M14 16h4"/></svg>',
      timers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>',
      info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>' };
    this.root.querySelector(".gicon").innerHTML = icons[g.kind];
    this.root.querySelector(".gtitle").textContent = g.title;
    this.root.querySelector(".gsub").textContent = g.sub;
    this.root.querySelector(".gdock").style.display = "";
    box.classList.toggle("graph", !!g.graph);
    box.classList.toggle("wide", g.kind === "music");
    box.hidden = false;
    this.guestBody();
    this.guestTouch(sc);
    this.guestDock();
  }
  guestBody() {
    const g = this.guests?.[this.openGuest], body = this.root.querySelector(".gbody");
    if (!g) return;
    if (g.kind === "music") {
      // her Radio card itself, in this frame (the maintainer, 2026-12-06: the radio redesigned on the host was never
      // on the tablet: this card drew its own, older one): the same element as her side page's, fed by her panel's
      // music.now and music.stations and acting through her panel's music actions, whatever plays the stream
      body.replaceChildren();
      import(`${ASSETS}nina-domain-card.js`).then(() => {
        if (this.guests?.[this.openGuest] !== g || body.querySelector("nina-domain-card")) return;
        const d = document.createElement("nina-domain-card");
        d.setConfig({ scene: "music", view: "^media_player", bare: true, subtitle: "" });
        for (const ev of ["pointerdown", "keydown", "input"]) d.addEventListener(ev, () => this.guestTouch());
        body.replaceChildren(d);
      }).catch(() => { body.textContent = "her radio's card did not load"; });
    } else if (g.kind === "timers") {
      body.innerHTML = `<div class="gpanel"><span class="k"></span><span class="v"></span></div>`;
      body.querySelector(".k").textContent = g.alarm ? "rings at " + new Date(g.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "time left";
      this.guestTick();
    } else {
      body.innerHTML = g.graph ? `<div class="gcap"></div><div class="ggraph"></div>` : `<div class="gcap"></div>`;
      body.querySelector(".gcap").textContent = g.text;
      if (g.graph) { // the forecast graph under her words, as on her Weather page; a touch keeps the card
        const box = body.querySelector(".ggraph");
        box.addEventListener("pointerdown", () => this.guestTouch());
        import(`${ASSETS}nina-weather.js`).then(() => {
          if (this.guests?.[this.openGuest] !== g) return;
          const w = document.createElement("nina-weather-card");
          w.setConfig({ panel: this.c.panel || location.origin });
          box.append(w);
        }).catch(() => {});
      }
    }
  }
  left(g) { const s = Math.max(0, Math.round((g.end - Date.now()) / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }
  guestTick() { // a timer's time left, once a second, only while one runs (the open card's panel, its tab)
    clearInterval(this.gTick);
    const t = this.guests?.timers;
    if (!t || !t.end) return;
    const draw = () => {
      if (Date.now() >= t.end) { clearInterval(this.gTick); this.guestEnd("timers"); return; }
      const v = this.root.querySelector(".gbody .v"); if (this.openGuest === "timers" && v) v.textContent = this.left(t);
      const tab = this.root.querySelector('.tab[data-k="timers"] span'); if (tab) tab.textContent = this.left(t);
    };
    draw(); this.gTick = setInterval(draw, 1000);
  }
  // musicFollow (in her app): the music's card follows the app's player, not only her tool calls: music she
  // started some other way (her habits, a station after a station) gets its tab; music stopped anywhere loses it
  // (2026-11-29, the user: "music card disappears but music still playing").
  musicFollow() {
    if (!window.NinaApp && !this.c.guests) return;
    const on = hub.musicOn; // her panel's radio line, the same on a host and in her app (not the app's own player)
    if (on === undefined) return; // no player line yet
    this.guests ||= {};
    if (on && !this.guests.music) {
      this.guests.music = { kind: "music", scene: "music", title: "Music", sub: "ask for a kind of music, a station, or “something”", station: this.lastStation || "the radio", at: Date.now() };
      if (this.openGuest !== "music") this.guestDock();
    } else if (!on && this.guests.music && Date.now() - this.guests.music.at > 15000) this.guestEnd("music"); // a station loading: given 15 s
  }
  // stopRadio: her app's own player (the tablet: NinaApp), else her music rules' stop through her panel, as the side page's
  // music card does (2026-11-29, the user: the ■ on her card did nothing on Pascal: NinaApp is only the tablet's)
  stopRadio() { // her music host's stop, on every device; her app's own player only if her panel does not answer
    return this.api("/api/do", { action: "music", arg: "stop" }).then((r) => { if (r?.error) throw r.error; })
      .catch(() => { window.NinaApp?.set("radio", false); });
  }
  running(key) { if (key === "stage") return !!this.stg; if (this.guests?.[key]?.kind === "info") return Date.now() - this.guests[key].at < INFO_MS; return key === "music" ? hub.musicOn !== false : key === "timers" ? !!(this.guests?.timers?.end > Date.now()) : false; }
  guestTouch(sc) { // the open card stays 8 s more (running: then docks) or show_seconds (nothing running: then closes)
    sc ||= this.scenes || { show_seconds: 12 };
    const key = this.openGuest; if (!key) return;
    clearTimeout(this.gIdle); clearInterval(this.gCount);
    const g = this.guests?.[key], graph = !!g?.graph, run = true; // every card docks to its glyph (the user, 2026-12-02)
    const until = Date.now() + (graph ? 30000 : g?.kind === "info" ? sc.show_seconds * 1000 : 8000); // a graph: half a minute to read it
    const note = this.root.querySelector(".gnote");
    const tick = () => { const s = Math.ceil((until - Date.now()) / 1000); note.textContent = run ? `to the edge in ${s} s · tap to keep it` : ""; };
    tick(); if (run) this.gCount = setInterval(tick, 1000);
    this.gIdle = setTimeout(() => { clearInterval(this.gCount); run ? this.guestMin() : this.guestEnd(key); }, until - Date.now());
  }
  guestMin() { // docked: the card closed, its process going on, its tab on the edge
    clearTimeout(this.gIdle); clearInterval(this.gCount); (this.gSteps || []).forEach(clearTimeout);
    this.root.querySelector(".guest").hidden = true;
    this.root.querySelector(".gimgs").replaceChildren(); // its images freed
    this.openGuest = null;
    this.guestDock();
  }
  guestEnd(key) { // closed: its process over (the radio stopped, the timer rung)
    if (this.guests) delete this.guests[key];
    if (this.openGuest === key) this.guestMin();
    if (key === "timers") clearInterval(this.gTick);
    this.guestDock();
  }
  guestDock() { // the tabs: the running guests not open, newest on top; still icons, one word
    const dock = this.root.querySelector(".dock");
    // one rule for every tool's card (the user, 2026-12-09: "all other tools should behave the same"): it lives while its
    // thing runs (the radio playing, a timer to its time, the stage open, an answer INFO_MS); its glyph is on the edge
    // all that time, but while its card is open over her face. Beside her pages a glyph always stays: what her pages
    // show changes under it (a tab tapped, home after a while), and the glyph brings its page again.
    for (const [k, g] of Object.entries(this.guests || {})) if (g.kind === "info" && !this.running(k)) { delete this.guests[k]; if (this.openGuest === k) this.openGuest = null; }
    const beside = window.__ninaShell && !window.__ninaShell.faceStage;
    const keys = Object.keys(this.guests || {}).filter((k) => (beside || k !== this.openGuest) && k !== "stage" && this.running(k))
      .sort((a, b) => this.guests[b].at - this.guests[a].at);
    const ends = Object.values(this.guests || {}).filter((g) => g.kind === "info").map((g) => g.at + INFO_MS - Date.now());
    clearTimeout(this.dockT); if (ends.length) this.dockT = setTimeout(() => this.guestDock(), Math.max(1000, Math.min(...ends) + 50));
    const icon = { music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l10-4"/><circle cx="8" cy="14" r="2.5"/><path d="M14 12h4M14 16h4"/></svg>',
      timers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>',
      stage: this.stageIcon(), weather: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 2v1.5M2 8h1.5M3.8 3.8l1 1M12.2 3.8l-1 1"/><path d="M9 19h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.4A2.8 2.8 0 0 0 9 19z"/></svg>' };
    const scIcon = (k) => `<img src="${ASSETS}scenes/${this.guests[k].scene}/1.webp" alt="" style="width:30px;height:30px;border-radius:50%;object-fit:cover">`;
    if (this.stg?.min) keys.unshift("stage"); // the stage docked: its tab, newest on top
    dock.replaceChildren(...keys.slice(0, 5).map((k) => { // five at most, the newest
      const b = document.createElement("button"); b.className = "tab"; b.dataset.k = k;
      const info = this.guests?.[k]?.kind === "info";
      b.setAttribute("aria-label", info ? `${this.guests[k].title}: open its card` : ({ music: "The radio", timers: "The timer", stage: ({ videos: "The video", weather: "The forecast" })[this.stg?.what] || "The photos" })[k] + ": open its card");
      b.innerHTML = (icon[k] || (info ? scIcon(k) : "")) + `<span>${info ? this.guests[k].title.toLowerCase() : k === "music" ? "radio" : k === "stage" ? (({ videos: "video", weather: "weather" })[this.stg?.what] || "photos") : this.left(this.guests[k])}</span>`;
      b.addEventListener("click", () => this.guestOpen(k));
      return b;
    }));
    if (this.guests?.music && !this.running("music") && Date.now() - this.guests.music.at > 15000) delete this.guests.music; // stopped elsewhere (her card's ■ radio, a crash); a station still loading keeps it
  }

  // ---- the stage: videos and photos as a guest over her face (the user, 2026-11-28: the Home Assistant
  // cards ported to her own screens). Her screen tool's "stage" events open it (videos: her playlist, a
  // search's videos, a playlist; photos: an album, from her own Google albums through album_photos, or
  // her scenes where there are none). It docks only when asked (the chevron, a swipe right, another card
  // opening): it is watched, not glanced at. Docked, a video plays on and a slideshow holds; × closes it.
  // While the person and she talk the video is paused (her panel's hush; the presenter's keeper, nina-hush.js), and it
  // plays on when she sleeps, unless the person paused, skipped or closed it meanwhile.
  stageIcon() {
    if (this.stg?.what === "weather") return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 2v1.5M2 8h1.5M3.8 3.8l1 1M12.2 3.8l-1 1"/><path d="M9 19h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.4A2.8 2.8 0 0 0 9 19z"/></svg>';
    return this.stg?.what === "videos"
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z" fill="currentColor"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.5"/></svg>';
  }
  stageEv(e) {
    if (!window.NinaApp && !this.c.guests) return;
    const shell = window.__ninaShell; // in her shell, asked now (a tablet turned over moves the stage); else the config
    if (shell ? !shell.faceStage : this.c.stage === false) return; // the side page beside her shows them: one stage, not two
    const s = e.show;
    if (s === "close") return this.stageEnd();
    if (s === "full" || s === "window") { if (this.stg) { if (this.stg.min) this.stageShow(); this.stageFull(s === "full"); } return; }
    if (({ next: 1, previous: 1, pause: 1, play: 1 })[s]) {
      if (!this.stg) return;
      if (s === "next" || s === "previous") this.stageAct(s === "next" ? "next" : "prev");
      else if ((s === "pause") === !!this.stg.playing) this.stageAct("play");
      return;
    }
    if (s === "videos" || s === "photos" || s === "weather") this.stageOpen(s, e);
  }
  stageOpen(what, o) {
    // shown again at her start (nina-presenter screenFrom): a video still until the person or she plays it; read once
    const still = what === "videos" && !!hub.screen.stillOnce;
    hub.screen.stillOnce = false;
    this.stageEnd(true);
    if (this.openGuest) this.guestMin();
    const st = this.stg = { what, o, playing: !still, muted: false, vol: 70, min: false, at: Date.now() };
    const q = (x) => this.root.querySelector(x), body = q(".sbody");
    q(".stage .gicon").innerHTML = this.stageIcon();
    q(".stage .gtitle").textContent = o.title || ({ videos: "Videos", weather: "Weather" })[what] || "Photos";
    q(".stage .gsub").textContent = what === "videos" ? (o.videos?.length ? `${o.videos.length} found` : "") : what === "weather" ? "the coming days" : (o.album || "Nina's gallery");
    q(".scount").textContent = "";
    const sctl = q(".sctl"); if (sctl) sctl.style.visibility = what === "weather" ? "hidden" : ""; // nothing to play or step through
    q(".sctl .sadd").hidden = what !== "photos"; q(".sctl .sform").hidden = true; // the picker: on the gallery only
    body.style.bottom = what === "weather" ? "0" : ""; // no controls' row under the graph
    // the weather's graph is see-through: its scene behind it, not the stage's black (the user, 2026-12-02: "a black card")
    q(".stage").style.background = what === "weather" ? `#1e1917 url("${ASSETS}scenes/weather/1.webp") center / cover` : "";
    if (what === "weather" && this.guests?.weather) { delete this.guests.weather; this.guestDock(); } // the stage shows it: not its card's glyph too
    if (what === "weather") { // her forecast graph (nina-weather.js), as on her Weather page: asked for, or what she was asked
      st.playing = false;
      body.innerHTML = "";
      import(`${ASSETS}nina-weather.js`).then(() => {
        if (this.stg !== st) return;
        const w = document.createElement("nina-weather-card");
        w.setConfig({ panel: this.c.panel || location.origin });
        w.style.cssText = "display:block;height:100%;overflow:auto;padding-top:56px;box-sizing:border-box"; // under the stage's own header
        body.append(w);
      }).catch(() => (body.textContent = "the forecast could not be loaded"));
    } else if (what === "videos") {
      const v = this.c.videos || { playlist: "PLSh0S6uPqqgA" }; // her own playlist (the Claudia videos), as on her Home Assistant screen
      const p = new URLSearchParams({ autoplay: still ? 0 : 1, mute: 1, loop: 1, playsinline: 1, rel: 0, modestbranding: 1, controls: 0, enablejsapi: 1, origin: location.origin });
      let src;
      if (o.videos?.length) { p.set("playlist", o.videos.join(",")); src = `https://www.youtube-nocookie.com/embed/${o.videos[0]}?${p}`; }
      else if (o.playlist || v.playlist) { p.set("list", o.playlist || v.playlist); src = `https://www.youtube-nocookie.com/embed/videoseries?${p}`; }
      else { p.set("playlist", v.video); src = `https://www.youtube-nocookie.com/embed/${v.video}?${p}`; }
      body.innerHTML = `<iframe allow="autoplay; encrypted-media; fullscreen" referrerpolicy="strict-origin-when-cross-origin" title="Videos"></iframe>`;
      const fr = body.querySelector("iframe");
      st.cmd = (func, args = []) => fr.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
      // YouTube's handshake: "listening" until the player answers; then its volume, and play
      let ready = false;
      st.hello = setInterval(() => fr.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1 }), "*"), 400);
      st.onMsg = (m) => {
        if (m.source !== fr.contentWindow) return;
        let d; try { d = JSON.parse(m.data); } catch { return; }
        if (!ready) { ready = true; clearInterval(st.hello); this.stageVolume(); if (!still) st.cmd("playVideo"); }
        const i = d.info || {};
        if (i.playerState !== undefined) { st.playing = i.playerState === 1 || i.playerState === 3; this.stageMark(); this.stageAudio(); }
      };
      addEventListener("message", st.onMsg);
      fr.src = src;
    } else {
      body.innerHTML = `<img alt=""><img alt="">`;
      st.album = o.album || "";
      this.api("/api/do", { action: "album_photos", arg: st.album }).then((r) => { if (r?.error) this.stagePics(null, r.error); }).catch(() => this.stagePics(null, "her panel is not reachable"));
    }
    this.stageMark();
    this.stageShow();
  }
  albumEv(e) { // the album's photos (or why not), for the slideshow open now
    const st = this.stg;
    if (!st || st.what !== "photos") return;
    this.stagePics(e.photos?.length ? e.photos : null, e.error || (e.photos ? "the album is empty" : ""), e.album);
  }
  async stagePics(urls, why, album) {
    const st = this.stg; if (!st || st.what !== "photos") return;
    if (!urls) { // no Google album here: her scenes, as her Home Assistant screen had on Pascal
      const sc = this.scenes ||= await fetch(`${ASSETS}scenes/scenes.json`).then((r) => r.json()).catch(() => null);
      urls = Object.entries(sc?.frames || {}).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => `${ASSETS}scenes/${k}/${i + 1}.webp`));
      this.root.querySelector(".stage .gsub").textContent = "her scenes"; if (why) console.log("stage photos: her scenes:", why); // no Google album here (no token, no album)
    } else {
      if (album) this.root.querySelector(".stage .gsub").textContent = album;
      clearTimeout(st.refresh); // Google's URLs last an hour: the list again before then, the place kept
      st.refresh = setTimeout(() => this.stg === st && this.api("/api/do", { action: "album_photos", arg: st.album }).catch(() => {}), 50 * 60000);
    }
    if (st.urls) { st.urls = urls; return; } // a refresh: the same show
    for (let i = urls.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [urls[i], urls[j]] = [urls[j], urls[i]]; }
    st.urls = urls; st.i = -1;
    this.stageStep(1);
  }
  stageStep(d) { // d photos on, shown now; the next in 10 s while it plays and is not docked
    const st = this.stg; if (!st?.urls?.length) return;
    clearTimeout(st.tm);
    st.i = (st.i + d + st.urls.length) % st.urls.length;
    const [a, b] = this.root.querySelectorAll(".sbody img");
    if (!a) return;
    const show = a.classList.contains("on") ? b : a, hide = show === a ? b : a;
    show.onload = () => { show.classList.add("on"); hide.classList.remove("on"); };
    show.onerror = () => { if (this.stg === st && st.playing && !st.min) st.tm = setTimeout(() => this.stageStep(1), 1000); };
    show.src = st.urls[st.i];
    this.root.querySelector(".scount").textContent = `${st.i + 1} / ${st.urls.length}`;
    if (st.playing && !st.min) st.tm = setTimeout(() => this.stageStep(1), 10000);
  }
  stageAct(f) {
    const st = this.stg; if (!st) return;
    hub.keeper().touched(st); // the person's (a control, or her screen tool asked): what the hush paused is theirs now
    if (st.what === "videos") {
      if (f === "prev") st.cmd?.("previousVideo");
      else if (f === "next") st.cmd?.("nextVideo");
      else if (f === "play") st.cmd?.(st.playing ? "pauseVideo" : "playVideo");
      return;
    }
    if (f === "prev") { st.playing = false; this.stageStep(-1); }
    else if (f === "next") this.stageStep(1);
    else if (f === "play") { st.playing = !st.playing; if (st.playing) this.stageStep(1); else clearTimeout(st.tm); }
    this.stageMark();
  }
  stageMark() {
    const b = this.root.querySelector('.sctl [data-f="play"]'); if (!b) return;
    b.innerHTML = this.stg?.playing
      ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5v14l12-7z"/></svg>';
  }
  // stagePlayers: what of the stage plays, for the hush (the presenter's keeper k): its YouTube player, any media element
  stagePlayers(k) {
    const st = this.stg; if (!st) return [];
    const els = mediaElements(this.root?.querySelector(".sbody"), k);
    return st.what === "videos" && st.cmd ? [youTube(st, st.cmd, () => !!st.playing, () => this.stg === st), ...els] : els;
  }
  // stageAudio: whether this stage's video is heard, told to her panel (stage_audio "SCREEN on|off", again every 30 s
  // while on): one sound at a time is her music rules' (they pause the radio for it and bring it back after, nina-cards.js
  // does the same on a wide screen). A Nina without the action: the app's radio stopped here, as before.
  stageAudio(gone) {
    const st = this.stg, on = !gone && !!st && st.what === "videos" && (!!st.playing || hub.keeper().holds(st)); // held by the hush: still its program
    this.sid ||= "f" + Math.random().toString(36).slice(2, 8);
    if (on === !!this.heard) return;
    this.heard = on;
    clearInterval(this.audioBeat); this.audioBeat = null;
    const tell = () => fetch(`${this.panel}/api/do`, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "stage_audio", arg: `${this.sid} ${this.heard ? "on" : "off"}` }) })
      .then((r) => r.json()).then((r) => { if (r?.error) this.stageAudioFallback(); }).catch(() => this.stageAudioFallback());
    tell();
    if (on) this.audioBeat = setInterval(tell, 30000);
  }
  stageAudioFallback() { if (this.heard && window.NinaApp?.get("radio")) { window.NinaApp.set("radio", false); this.guestEnd("music"); } }
  stageVolume() {
    const st = this.stg; if (!st?.cmd) return;
    st.cmd("unMute"); st.cmd("setVolume", [Math.round(st.vol)]);
  }
  stageShow() { // open: over her lower half (the right half on its side)
    const st = this.stg; if (!st) return;
    if (this.openGuest) this.guestMin();
    st.min = false;
    this.root.querySelector(".stage").hidden = false;
    if (st.what === "photos" && st.playing && st.urls) this.stageStep(0);
    this.guestDock();
  }
  // stageFull: the photos or the video over the whole screen (the user, 2026-11-28), and back: the card over
  // all of hers; the page's own full screen too where it may (not in her app: the card is the screen there)
  stageFull(on) {
    const st = this.stg; if (!st) return;
    st.full = on;
    const box = this.root.querySelector(".stage"), b = box.querySelector(".sfull");
    box.classList.toggle("full", on);
    b.title = on ? "Back to the card" : "Full screen"; b.setAttribute("aria-label", b.title);
    b.innerHTML = on
      ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
    if (on && !window.NinaApp && box.requestFullscreen && !document.fullscreenElement) box.requestFullscreen().catch(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  stageMin() { // docked: its tab on the edge; a video plays on, a slideshow holds
    const st = this.stg; if (!st) return;
    if (st.full) this.stageFull(false);
    st.min = true; clearTimeout(st.tm);
    this.root.querySelector(".stage").hidden = true;
    this.guestDock();
  }
  stageEnd(quiet) { // closed: the player gone, nothing left running
    const st = this.stg; if (!st) return;
    if (st.full) this.stageFull(false);
    clearInterval(st.hello); clearTimeout(st.tm); clearTimeout(st.refresh);
    if (st.onMsg) removeEventListener("message", st.onMsg);
    this.stageAudio(true); // closed: not heard any more
    this.stg = null;
    const box = this.root.querySelector(".stage");
    box.hidden = true; box.querySelector(".sbody").replaceChildren();
    if (!quiet) this.guestDock();
  }
  show(name, on) { const f = this.frames?.[name]; if (f) f.classList.toggle("on", on); if (this.target) this.target[name] = on ? 1 : 0; }
  // gl3d: the frames and the depth in one shader; it steps aside if the machine is too slow.
  gl3d() {
    if (!this.depth.naturalWidth || !this.frames.neutral.naturalWidth) return;
    const rig = this.root.querySelector(".rig");
    const cv = document.createElement("canvas");
    const gl = cv.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) return;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 p; varying vec2 v; void main(){ v = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision mediump float; varying vec2 v;
      uniform sampler2D t0, t1, t2, t3, t4, td; uniform float w1, w2, w3, w4, zoom; uniform vec2 off, vis, org;
      void main(){
        vec2 uv = org + ((v - .5) / zoom + .5) * vis;
        float d = texture2D(td, uv).r;
        uv += off * (d - .45);
        vec4 c = texture2D(t0, uv); // each frame differs from the base only at its patch: the differences add
        vec4 o = c + w1 * (texture2D(t1, uv) - c) + w2 * (texture2D(t2, uv) - c)
                   + w3 * (texture2D(t3, uv) - c) + w4 * (texture2D(t4, uv) - c);
        gl_FragColor = clamp(o, 0., 1.); }`));
    gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const ap = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    const names = ["neutral", "talk-a", "talk-b", "blink", "smile"];
    [...names.map((n) => this.frames[n] || this.frames.neutral), this.depth].forEach((img, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.uniform1i(gl.getUniformLocation(pr, i < 5 ? "t" + i : "td"), i);
    });
    const U = (n) => gl.getUniformLocation(pr, n);
    const uw = [null, U("w1"), U("w2"), U("w3"), U("w4")], uz = U("zoom"), uo = U("off"), uv = U("vis"), ug = U("org");
    const tau = { "talk-a": 70, "talk-b": 70, blink: 110, smile: 400 }, w = { "talk-a": 0, "talk-b": 0, blink: 0, smile: 0 };
    rig.appendChild(cv); rig.classList.add("gl");
    const ia = this.frames.neutral.naturalWidth / this.frames.neutral.naturalHeight;
    let last = performance.now(), t0 = last, slow = 0, frames = 0, ox = 0, oy = 0;
    const stop = () => { cancelAnimationFrame(this.raf); clearTimeout(this.tm); this.raf = null; };
    const fallback = (why) => { stop(); cv.remove(); rig.classList.remove("gl"); this.gl = null; console.info("nina-card: parallax off:", why); };
    // paced by a timer, one frame asked for each frame drawn (a loop that asks 60 times a second
    // and draws 15 is throttled by the browsers to 1 a second, and wakes them for nothing)
    const next = (every) => { this.tm = setTimeout(() => { this.raf = requestAnimationFrame(draw); }, Math.max(0, every - 8)); };
    const draw = (now) => {
      const cl0 = rig.classList, asleep = cl0.contains("slow"), busy = cl0.contains("fast") || cl0.contains("lean");
      // 30 or 15 frames a second; config fps: [busy, rest] lower for a small device (the Fire 7's Mali-450
      // at 15/30: a third of a core at rest, 2026-11-27)
      const fps = this.c.fps || [30, 15], every = 1000 / (busy ? fps[0] : fps[1]);
      next(every);
      const dt = now - last;
      last = now; frames++;
      if (frames > 5 && now - t0 < 6000) { slow = dt > every + 50 ? slow + dt : Math.max(0, slow - dt); if (slow > 3000) return fallback("too slow (" + Math.round(dt) + " ms a frame)"); }
      if (asleep && Object.keys(w).every((n) => Math.abs((this.target[n] || 0) - w[n]) < .01)) { // settled: rest until she wakes
        if (++this.still > 8) { stop(); return; }
      } else this.still = 0;
      const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 1.5) * (this.c.gl_scale || 1); // gl_scale < 1: fewer pixels, scaled up (a small GPU)
      const cw = Math.round(r.width * dpr), ch = Math.round(r.height * dpr);
      if (!cw || !ch) return;
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; gl.viewport(0, 0, cw, ch); }
      const ca = cw / ch; // object-fit: cover, object-position 50% 35%
      const vis = ca > ia ? [1, ia / ca] : [ca / ia, 1];
      gl.uniform2f(uv, vis[0], vis[1]); gl.uniform2f(ug, (1 - vis[0]) * .5, (1 - vis[1]) * .35);
      for (const n in w) w[n] += ((this.target[n] || 0) - w[n]) * Math.min(1, dt / tau[n]);
      names.slice(1).forEach((n, i) => gl.uniform1f(uw[i + 1], this.frames[n] ? w[n] : 0));
      const s = now / 1000, cl = rig.classList, amp = cl.contains("slow") ? .012 : cl.contains("fast") ? .03 : .025;
      const sp = cl.contains("slow") ? .6 : cl.contains("fast") ? 1.4 : 1;
      let tx = amp * Math.sin(s * sp * 2 * Math.PI / 9) + (cl.contains("lean") ? .02 : 0), ty = amp * .5 * Math.sin(s * sp * 2 * Math.PI / 13 + 1);
      const vw = hub.viewer, flip = this.c.viewer_flip ? -1 : 1;
      if (vw && Date.now() - vw.at < 10000 && !cl.contains("slow")) { // someone there: she turns to them, the drift calms
        const k = Math.max(-1, Math.min(1, (vw.angle || 0) / 40)), e = Math.max(-1, Math.min(1, (vw.elevation || 0) / 30));
        tx = -flip * .035 * k + tx * .3; ty = -.02 * e + ty * .3;
      }
      ox += (tx - ox) * Math.min(1, dt / 600); oy += (ty - oy) * Math.min(1, dt / 600);
      gl.uniform2f(uo, ox, oy); gl.uniform1f(uz, 1.05 + .004 * Math.sin(s * 2 * Math.PI / 4.5));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    this.gl = { start: () => { if (!this.raf) { last = performance.now(); this.raf = requestAnimationFrame(draw); } }, stop };
    document.addEventListener("visibilitychange", () => this.gl && (document.hidden ? this.gl.stop() : this.gl.start()));
    // a resize clears a WebGL canvas: draw again, even asleep (her loop rests once settled; a page
    // that settles its size after the first frames, as her remote screen does, showed black)
    new ResizeObserver(() => { this.still = 0; this.gl?.start(); }).observe(cv);
    if (this.isConnected) this.gl.start();
  }
  mouth(name) { for (const m of ["talk-a", "talk-b"]) this.show(m, m === name); }
  // animate runs her face's timers while the card is on the page.
  animate(run) {
    clearTimeout(this.tBlink); clearTimeout(this.tMouth);
    if (!run || !this.frames) return;
    const blink = () => {
      const s = hub.status;
      if (s && (s.awake || s.mind)) {
        this.show("blink", true);
        setTimeout(() => this.show("blink", false), 120);
        if (Math.random() < .15) setTimeout(() => { this.show("blink", true); setTimeout(() => this.show("blink", false), 110); }, 300);
      }
      this.tBlink = setTimeout(blink, 2500 + Math.random() * 3800);
    };
    const mouth = () => {
      if (hub.status?.speaking || Date.now() < hub.talkUntil) { // her voice, or her text reply with the voice off
        const r = Math.random();
        this.mouth(r < .4 ? "talk-a" : r < .75 ? "talk-b" : null);
        this.wasSpeaking = true;
        this.tMouth = setTimeout(mouth, 85 + Math.random() * 95);
        return;
      }
      if (this.wasSpeaking) {
        this.wasSpeaking = false; this.mouth(null);
        if (Math.random() < .55) { this.show("smile", true); setTimeout(() => this.show("smile", false), 1400 + Math.random() * 1200); }
      }
      this.tMouth = setTimeout(mouth, 120);
    };
    this.tBlink = setTimeout(blink, 1500); this.tMouth = setTimeout(mouth, 120);
  }
  render() {
    if (!this.root) return;
    if (this.faceWait && this.faceKnown()) { clearTimeout(this.faceWait); this.faceWait = null; this.face(); } // her first face: who she is now
    const si = this.standIn(), want = si ? "@" + si.name : null; // who is here: a stand-in's face, or Nina's again
    const nm = this.root.querySelector(".name")?.firstChild; // and her name over it
    if (nm && nm.nodeType === 3 && (hub.personas || !this.faceWait)) nm.textContent = (si ? si.said : "Nina") + " "; // once who is here is known
    if (this.persona && want && this.persona !== want) this.swap(want);
    else if (this.persona?.startsWith("@") && !want) this.swap(hub.persona || "");
    else if (this.persona && !this.pinned && !want && hub.persona && hub.persona !== this.persona && this.names?.includes(hub.persona)) this.swap(hub.persona);
    this.showPrefs();
    const fl = this.root.querySelector(".flag"), su = hub.surprises; // ⚑ N: surprises she has not told about
    fl.hidden = !hub.status || !su || (!su.unseen && !su.open);
    if (su) {
      fl.textContent = su.unseen ? `⚑ ${su.unseen}` : "⚑";
      fl.classList.toggle("quiet", !su.unseen);
      fl.title = `${su.unseen} new surprise${su.unseen === 1 ? "" : "s"}, ${su.open} open in the domains' records: tap to hear them`;
    }
    this.root.querySelectorAll("button[data-p]").forEach((b) => { // the mic and her voice are hers: off without her
      b.disabled = !hub.status;
      b.title = hub.status ? "" : "Nina is not running: nothing to switch";
    });
    if (hub.status) this.status(hub.status);
    else { // no Nina (her panel not reachable): her face rests, eyes closed, nothing drawn
      this.state("Nina is not running here");
      if (this.frames) { // …unless someone is at the screen (the radar): then she looks up
        const attend = !!hub.presence?.inReach, rig = this.root.querySelector(".rig");
        this.show("blink", !attend); rig.classList.toggle("slow", !attend); rig.classList.toggle("lean", attend); rig.classList.remove("fast");
        if (attend && this.isConnected && !document.hidden) this.gl?.start();
      }
    }
    { const pk = this.root.querySelector(".pick"), p = hub.pick;
      pk.hidden = !(p && p.png);
      if (p && p.png) {
        if (pk.querySelector("img").src !== p.png) pk.querySelector("img").src = p.png;
        pk.querySelector(".pickn").textContent = p.copying ? "Copying the photos into her album…" :
          `Scan with your phone: pick photos in Google Photos for ${p.album ? "“" + p.album + "”" : "her album"}.`;
      }
      if (hub.pickNote && Date.now() - hub.pickNote.at < 8000) this.state(hub.pickNote.text); }
    const max = this.c.message_max_age * 1000;
    const msgs = hub.msgs.filter((m) => !max || Date.now() - m.t <= max).slice(-this.c.max_messages);
    const chat = this.root.querySelector(".chat");
    const bubble = (m) => {
      const b = document.createElement("div");
      b.className = "b " + m.cls + (m.live ? " live" : "");
      if (!m.parts) { b.textContent = m.text; return b; }
      m.parts.filter((p) => p.text).forEach((p, i) => { // the utterances as the endpointer split them
        if (i) { const c = document.createElement("span"); c.className = "cut"; c.title = "a pause: the utterance split here"; b.appendChild(c); }
        const sp = document.createElement("span"); sp.className = "seg" + (p.final ? "" : " live"); sp.textContent = p.text; b.appendChild(sp);
      });
      return b;
    };
    const nodes = msgs.filter((m) => !m.parts || m.parts.some((p) => p.text)).map(bubble);
    // the dots: not in her app (its state line says it, and their animation kept her screen repainting)
    if (hub.listening != null && hub.status?.awake !== false && !window.NinaApp) { const d = document.createElement("div"); d.className = "b listening"; d.title = "listening"; nodes.push(d); }
    chat.replaceChildren(...nodes);
    chat.scrollTop = chat.scrollHeight;
  }
  set hass(h) {
    this._hass = h;
    const ve = h?.states?.[this.c.viewer || "sensor.nina_viewer"];
    if (ve) { // presence: someone in reach of the screen and she attends (eyes open, leaning in), asleep or not
      const pr = { present: ve.state === "present", near: !!ve.attributes?.near, inReach: ve.state === "present" && !!ve.attributes?.in_reach };
      if (!hub.presence || pr.inReach !== hub.presence.inReach || pr.near !== hub.presence.near || pr.present !== hub.presence.present) { hub.presence = pr; hub.emit(); }
    }
    // the radar (fsttm-live cmd/radar): state present | absent, attributes distance (m) and, from a radar
    // that has one (an LD2450; the LD2410C has none), angle in degrees
    if (ve && ve.state === "present" && isFinite(+ve.attributes?.angle)) {
      const at = Date.parse(ve.last_updated);
      if (!hub.viewer || at > hub.viewer.at) hub.viewer = { angle: +ve.attributes.angle, distance: +ve.attributes?.distance || null, elevation: +ve.attributes?.elevation || 0, at };
    }
    const p = h?.states?.["sensor.nina_persona"]?.state;
    if (this.persona && !this.pinned && !this.standIn() && p && p !== this.persona && this.names?.includes(p)) this.swap(p);
  }
  // swap: her mood changed: the face fades out, the new persona's frames in. A face just put up is kept FACE_HOLD_MS
  // first (the user, 2026-12-05: at her start the kept face was replaced by her mood of the day as it came, one person
  // and at once another): asked sooner, the latest mood asked is swapped in when the hold is over, once.
  swap(name) {
    const wait = (this.faceAt || 0) + FACE_HOLD_MS - Date.now();
    if (wait > 0) {
      this.swapNext = name;
      this.tSwap ??= setTimeout(() => {
        this.tSwap = null;
        const next = this.swapNext; this.swapNext = null;
        if (next && next !== this.persona) this.swap(next);
      }, wait);
      return;
    }
    if (this.swapping) return;
    this.swapping = true;
    const f = this.root.querySelector(".face"), rig = this.root.querySelector(".rig");
    f.style.transition = "opacity .9s ease"; f.style.opacity = "0";
    setTimeout(() => {
      this.gl?.stop(); this.gl = null;
      rig.querySelector("canvas")?.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
      rig.replaceChildren(); rig.classList.remove("gl");
      this.face(name); this.render();
      const back = () => { f.style.opacity = "1"; this.swapping = false; };
      this.frames.neutral.complete ? back() : this.frames.neutral.addEventListener("load", back, { once: true });
      setTimeout(back, 3000);
    }, 900);
  }
  getCardSize() { return 5; }
  async api(path, body) {
    const r = await fetch(this.panel + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
    const t = await r.text(); // an error comes as {error}; a plain-text one is kept as one
    try { return JSON.parse(t); } catch { return { error: t || r.statusText }; }
  }
  async toggle(p) {
    if (window.NinaApp) { // her app (fsttm-live's Android app): its mic and its speaker, switched by the app
      window.NinaApp.set(p, !window.NinaApp.get(p));
      setTimeout(() => hub.emit(), 50); // the app applies it on its own thread
      return;
    }
    if (this.c.remote) { // this device's microphone and speaker, not the room's
      try { await remote.toggle(this.panel, p); } catch (e) { this.state(p === "mic" ? "no microphone here: " + (e.message || e) : String(e)); }
      hub.emit();
      return;
    }
    const on = !hub.prefs?.[p];
    try { await this.api("/api/prefs", { [p]: on }); hub.prefs = Object.assign(hub.prefs || {}, { [p]: on }); hub.emit(); } catch (e) { this.state("her panel is not reachable"); }
  }
  showPrefs() {
    // (her app's radio: its guest card's tab on the edge, not a button in the bar: the user, 2026-11-28)
    this.root.querySelectorAll("button[data-p]").forEach((b) => b.classList.toggle("on",
      window.NinaApp ? window.NinaApp.get(b.dataset.p) : this.c.remote ? !!remote[b.dataset.p] : !!hub.prefs?.[b.dataset.p]));
  }
  // the QR code to Nina Pocket's install page, over the whole screen; a tap anywhere, or a minute, closes it
  showAppCode() {
    let pop = this.root.querySelector(".qrpop");
    if (!pop) {
      pop = document.createElement("div");
      pop.className = "qrpop";
      pop.innerHTML = `<div class="box"><img alt="QR code: nina-ai-dev.github.io/pocket" src="${new URL("qr-pocket.svg", import.meta.url)}">
        <div class="t">Nina on your phone</div><div class="u">Scan with your camera · nina-ai-dev.github.io/pocket</div></div>`;
      pop.addEventListener("click", () => { pop.hidden = true; clearTimeout(this.qrTimer); });
      this.root.append(pop);
    }
    pop.hidden = false;
    clearTimeout(this.qrTimer);
    this.qrTimer = setTimeout(() => { pop.hidden = true; }, 60000);
  }
  // state: her status line, one word; why (if any): a small cloud after it, why its title (her name listened for by Google)
  state(t, why = "") {
    const e = this.root.querySelector(".state");
    e.textContent = t; e.classList.toggle("cloud", !!why);
    if (why) { e.title = why; e.setAttribute("aria-label", `${t}, ${why}`); }
    else if (t.length > 24) { e.title = t; e.removeAttribute("aria-label"); } // a long note, cut on a small screen: whole here
    else { e.removeAttribute("title"); e.removeAttribute("aria-label"); }
  }
  status(s) {
    const orb = this.root.querySelector(".orb");
    orb.className = "orb" + (s.awake ? "" : " asleep") + (s.hearing ? " hearing" : "") + (s.speaking ? " speaking" : "");
    if (this.frames) {
      // still: not awake is asleep enough (her voice's link may stay open to hear her name: pero, mind true asleep), unless
      // she speaks or replies (a note told asleep); and she rests even with someone at the screen
      const stillOn = !!(this.c.still || hub.settings?.still); // her settings' (nina.yaml screen.still), read with each of her states
      this.toggleAttribute("still", stillOn); // asleep, nothing moves (no sway, no looking up): nothing repainted
      const still = stillOn && !s.awake && !s.speaking && !s.replying;
      const asleep = still || (!s.mind && !s.awake), attend = !!hub.presence?.inReach && !still; // someone at the screen: she looks up
      if ((!asleep || attend) && this.isConnected && !document.hidden) this.gl?.start(); // drawing rests while she sleeps alone
      this.show("blink", asleep && !attend);
      const rig = this.root.querySelector(".rig");
      rig.classList.toggle("slow", asleep && !attend);
      rig.classList.toggle("fast", !!s.speaking);
      rig.classList.toggle("lean", (!!s.hearing || attend) && !s.speaking);
    }
    // asleep, a voice is only a voice: "listening" from her name on (the user, 2026-12-01: the radio on, she seemed to
    // wake for half a second and sleep again; she had not heard her name)
    // asleep with the wake word off, the room's sound goes to Google's transcription to catch her name: said so (the
    // maintainer, 2026-12-05)
    // (the user, 2026-12-09: on the phone that was a long line): one word, and a small cloud after it, its words its title
    const t = !s.mind && !s.awake ? "asleep" : s.speaking ? "speaking" : s.replying ? "thinking" : s.hearing && (s.awake || s.heeding) ? "listening" : s.awake ? "here" : "asleep";
    this.state(t, t === "asleep" && s.ears === "cloud" ? "listening for her name through Google" : "");
    this.holdShown();
  }
  // a terminal waiting for her (her panel's turns): its state and hint say so, with its place, the hold music playing
  holdShown() {
    if (!this.c.remote) return;
    const h = remote.hold, hint = this.root.querySelector(".hint");
    if (h) {
      this.state(h.pos > 1 ? `busy · ${h.pos} in line` : "busy · you are next");
      hint.textContent = "I'm talking with someone else. Please wait: I'll be with you in a moment.";
      this.held = true;
    } else if (this.held) {
      this.held = false;
      hint.textContent = this.c.input ? "Write to her below." : "Say “Nina”, or tap the mic.";
    }
  }
}
// what her screen shows, told to her panel after each change (the presenter's saveScreen): a page starting, here or on
// another screen, shows it again
for (const m of ["guestOpen", "guestMin", "guestEnd", "stageOpen", "stageMin", "stageEnd"]) {
  const f = NinaCard.prototype[m];
  NinaCard.prototype[m] = function (...a) { const r = f.apply(this, a); if (this.c?.shared) hub.saveScreen(); return r; };
}
customElements.define("nina-card", NinaCard);
// F9 the mic, F8 her voice, as fsttm-web's panel (the user, 2026-11-30): on any page with her card, switched by the
// first card there, as its own buttons switch them (the room's, a remote card's device, her app's); not while typing
if (!window.__ninaKeys) {
  window.__ninaKeys = true;
  const keyPref = { F9: "mic", F8: "voice" };
  addEventListener("keydown", (e) => {
    const p = keyPref[e.key];
    if (!p || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const t = e.composedPath()[0]; // inside a card's shadow root: the field itself, not the card
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    const card = [...hub.cards].find((c) => c.root && c.isConnected);
    if (!card) return;
    e.preventDefault();
    card.toggle(p);
  });
}
addEventListener("pagehide", () => hub.cards.forEach((c) => c.stageAudio?.(true))); // the page left (a reload, the app closing): its video not heard
window.customCards = window.customCards || [];
window.customCards.push({ type: "nina-card", name: "Nina", description: "Nina: her state, the mic and her voice, the conversation." });
