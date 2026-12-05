// Nina's domain card (acasa ha-ui, 2026-11-25; the user's design 2: the Codex scenes as the
// backgrounds of Home Assistant cards, not over Nina's face, whose one face stays hers). Any card
// (config: card) framed in Nina's look: the domain's scene faint behind it, its icon and title.
// When Nina uses the domain (her panel's tool events: tools), the card blooms: the scene comes up,
// its frames turn, her words as the caption; then it collapses back into the icon, which keeps a mark
// (a timer: its countdown until it rings).
//
//   type: custom:nina-domain-card
//   scene: timers            # www/nina/scenes/<scene>/<n>.webp (scenes.json: frames, tools)
//   title: Timers
//   icon: mdi:timer-sand
//   card: {…}                # optional: the Home Assistant card inside
//   swatches: [{name: warm, color: "#f6c27a", say: "make the bedroom light warm white"}]  # optional
//   countdown: true          # a timer's minutes (the tool's args) counted down on the icon
//   height: 180px            # optional
//   compact: true            # no header row: the icon small in the corner (a crowded page)
//   focus: "15% 20%"         # the crop's centre (object-position): a small card shows the scene's object
//   entities: [light.bedroom_led]  # their changes bloom it too (the domain used from Home Assistant, not by Nina)
//   view: "^(calendar|list|todo)"  # her own screens (no Home Assistant): her context lines whose keys match, as
//                            # the card's content (her panel's view event: the weather, the agenda, the timers, the players)
//   inside: [nina-weather-card, {}]  # her own screens: one of her cards as the content, in this frame (her words on top
//                            # when she uses the domain), instead of the lines
//   controls_only: true      # her own screens: only its controls and, in its subtitle, what plays (the Radio on Home: the
//                            # user, 2026-12-05); opened large (a tap on its icon or title) it has its lines and stations
//   collapsible: true        # a glyph in its corner folds the card to its head and controls, and opens it again (a
//                            # touch screen: the Radio card on Home, the user, 2026-12-04); remembered on this screen
//   expand_inside: [nina-weather-card, {}]  # her own screens: the card opened large holds this card of hers instead of
//                            # the lines (the user, 2026-12-02: the weather's tap opens the same graph as its tab, in this frame)
const EXPAND = import(new URL(`nina-expand.js?v=m${Math.floor(Date.now() / 60000)}`, import.meta.url)); // a card opened large (its own version: fresh each minute, like nina-boot's)
// one event stream to her panel per page, shared by all of Nina's modules (a browser keeps six
// connections to a host: a stream each, on two pages, left none for her panel's other requests)
const ninaStream = (panel) => ((window.__ninaStreams ||= {})[panel] ||= (() => {
  const t = new EventTarget();
  const open = () => {
    const es = new EventSource(`${panel}/api/events`);
    for (const k of ["ev", "status"]) es.addEventListener(k, (m) => t.dispatchEvent(new MessageEvent(k, { data: m.data })));
    es.onopen = () => t.dispatchEvent(new Event("up"));
    es.onerror = () => { es.close(); t.dispatchEvent(new Event("down")); setTimeout(open, 5000); };
  };
  open();
  return t;
})());
const ASSETS = new URL(".", import.meta.url).pathname;
const SCENES = fetch(`${ASSETS}scenes/scenes.json`).then((r) => r.json()).catch(() => ({ frames: {}, tools: {}, events: {} }));

// one connection to Nina's panel for every domain card on the page
const bus = window.__ninaDomainBus || (window.__ninaDomainBus = {
  cards: new Set(), started: false, panel: (globalThis.NINA_PANEL || (location.protocol === "https:" ? `https://${location.hostname}` : `http://${location.hostname}:8770`)),
  start() {
    if (this.started) return;
    this.started = true;
    ninaStream(this.panel).addEventListener("ev", (m) => {
      const e = JSON.parse(m.data);
      if (e.ev === "tool") this.cards.forEach((c) => c.cue(e));
      if (e.ev === "view") { this.view = e.lines || []; this.cards.forEach((c) => c.showView()); }
    });
    fetch(`${this.panel}/api/state`).then((r) => r.json()).then((s) => { // the last one, sticky on her panel
      if (!this.view && s.facts?.view) { this.view = s.facts.view.lines || []; this.cards.forEach((c) => c.showView()); }
    }).catch(() => {});
  },
});

class NinaDomainCard extends HTMLElement {
  setConfig(c) {
    if (!c.scene) throw new Error("nina-domain-card: a scene is needed");
    this.c = Object.assign({ frame: 1, show_seconds: 10 }, c);
    if (this.root) return;
    this.root = this.attachShadow({ mode: "open" });
    this.root.innerHTML = `
<style>
  /* Nina's card scheme (2026-11-25, the user: the scene is each card's background, the widgets on it
     transparent; no semi-transparent panels splitting the picture) */
  :host { display: block; }
  ha-card { position: relative; overflow: hidden; padding: 12px 14px; box-sizing: border-box; min-height: 64px;
            background: #14100e; color: #fff; border: 0;
            --primary-text-color: #fff; --secondary-text-color: rgba(255,255,255,.78); --state-icon-color: #fff;
            --ha-card-background: transparent; --card-background-color: transparent; --ha-card-box-shadow: none;
            --ha-card-border-width: 0; --divider-color: rgba(255,255,255,.12);
            --bubble-main-background-color: transparent; --bubble-button-main-background-color: transparent;
            --bubble-media-player-main-background-color: transparent; --bubble-secondary-background-color: transparent;
            --bubble-main-buttons-background-color: transparent; --bubble-button-background-color: transparent;
            --bubble-icon-background-color: rgba(0,0,0,.35); --bubble-media-player-button-background-color: rgba(0,0,0,.35);
            --bubble-sub-button-background-color: rgba(0,0,0,.35); --bubble-select-main-background-color: transparent; }
  ha-card * { text-shadow: 0 1px 3px rgba(0,0,0,.65); }
  .bg { position: absolute; inset: 0; pointer-events: none; }
  .bg img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 30%;
            opacity: 0; transform: scale(1.06); transition: opacity 1.6s ease, transform 9s ease-out; }
  .bg img.on { opacity: 1; transform: scale(1.0); }
  /* legible edges only: the picture stays whole in the middle */
  .bg::after { content: ""; position: absolute; inset: 0;
               background: linear-gradient(to bottom, rgba(10,8,7,.72) 0, rgba(10,8,7,.18) 28%, rgba(10,8,7,.12) 60%, rgba(10,8,7,.7) 100%); }
  .head { position: relative; display: flex; align-items: center; gap: 10px; }
  ha-card.expandable .icon, ha-card.expandable .title { cursor: pointer; }
  ha-card.expandable .icon:hover { background: #d97757; }
  .icon { position: relative; width: 38px; height: 38px; border-radius: 50%; flex: none; display: grid; place-items: center;
          background: rgba(0,0,0,.38); color: #fff; transition: background .6s, transform .6s; }
  .icon.mark { background: #d97757; }
  ha-card.bloom .icon { transform: scale(1.15); }
  .icon .badge { position: absolute; bottom: -6px; left: 50%; transform: translateX(-50%); font-size: 10px; font-weight: 600;
                 padding: 1px 6px; border-radius: 999px; background: #d97757; color: #fff; white-space: nowrap; text-shadow: none; }
  .icon .badge:empty { display: none; }
  .title { font-weight: 600; letter-spacing: .01em; }
  .fold { margin-left: auto; width: 44px; height: 44px; border-radius: 50%; border: 0; flex: none; display: none; place-items: center;
          cursor: pointer; color: #fff; background: rgba(0,0,0,.38); }
  .fold:active { transform: scale(.92); }
  ha-card.collapsible .fold { display: grid; }
  .sub { font-size: .85em; color: rgba(255,255,255,.8); }
  .caption { position: relative; margin-top: 8px; font-size: 1.05em; line-height: 1.35;
             max-height: 0; opacity: 0; overflow: hidden; transition: max-height .8s ease, opacity .8s ease; }
  ha-card.bloom .caption { max-height: 120px; opacity: 1; }
  .inner { position: relative; margin-top: 8px; }
  .inner:empty { display: none; margin: 0; }
  .mbtns { display: flex; gap: 10px; margin-top: 12px; }
  .mbtns button { width: 44px; height: 44px; border-radius: 50%; border: 0; display: grid; place-items: center; cursor: pointer;
    color: #fff; background: rgba(0,0,0,.45); backdrop-filter: blur(6px); }
  .mbtns button:first-child { background: var(--nina-accent, #d9714e); }
  .mbtns button:disabled { opacity: .5; }
  .vl { font-size: .92em; line-height: 1.35; margin: 4px 0; } .vl b { font-weight: 600; }
  ha-card.tall .vl { font-size: 1.02em; margin: 8px 0; }
  .vl.list ol { margin: 4px 0 0; padding-left: 1.7em; } .vl.list li { margin: 3px 0; padding-left: 2px; }
  .vl.list li .at { display: block; font-size: .78em; opacity: .6; } .vl.list .none { opacity: .6; font-size: .9em; }
  .vl.stations { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 6px; margin-top: 8px; }
  .vl.stations .st { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; padding: 7px 9px; border: 0;
    border-radius: 10px; background: rgba(20,16,14,.62); color: #f3eee8; font: inherit; font-size: .86em; text-align: left; cursor: pointer;
    border: 1px solid rgba(233,221,211,.12); }
  .vl.stations .st:hover { background: rgba(20,16,14,.78); }
  .vl.stations .st.on { background: rgba(217,119,87,.85); border-color: transparent; }
  .vl.stations .st.asked { opacity: .6; }
  .vl.stations .n { font-weight: 600; width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vl.stations .g { font-size: .82em; opacity: .75; }
  .vl.timers ul { list-style: none; margin: 2px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .vl.timers li { display: flex; align-items: baseline; gap: 10px; padding: 4px 10px; border-radius: 10px; background: rgba(20,16,14,.55); }
  .vl.timers .what { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vl.timers .left { font-variant-numeric: tabular-nums; font-weight: 600; color: #f0a03c; white-space: nowrap; }
  .swatches { position: relative; display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
  .swatches:empty { display: none; }
  .sw { width: 34px; height: 34px; border-radius: 50%; border: 2px solid rgba(255,255,255,.6); cursor: pointer; padding: 0;
        box-shadow: 0 1px 6px rgba(0,0,0,.5); }
  .sw:active { transform: scale(.92); }
  ha-card.compact { padding: 4px 6px; }
  ha-card.compact .head { position: absolute; top: 6px; right: 8px; z-index: 2; }
  ha-card.compact .head .title, ha-card.compact .head .sub { display: none; }
  ha-card.compact .icon { width: 26px; height: 26px; --mdc-icon-size: 16px; }
  ha-card.compact .inner { margin-top: 0; margin-right: 30px; }
  ha-card.compact .caption { position: absolute; left: 10px; right: 40px; bottom: 8px; margin: 0; z-index: 2; }
  /* a small card blooming: its lines step back while her words are on it (the tablet, 2026-12-03: they ran over each other) */
  ha-card.compact .inner { transition: opacity .4s ease; } ha-card.compact.bloom .inner { opacity: 0; }
</style>
<ha-card>
  <div class="bg"></div>
  <div class="head"><div class="icon"><ha-icon></ha-icon><span class="badge"></span></div>
    <div><div class="title"></div><div class="sub"></div></div><button class="fold" type="button"></button></div>
  <div class="caption"></div>
  <div class="swatches"></div>
  <div class="inner"></div>
</ha-card>`;
    const card = this.root.querySelector("ha-card");
    if (this.c.height) card.style.minHeight = this.c.height;
    if (this.c.compact) card.classList.add("compact");
    if (parseInt(this.c.height) >= 400) card.classList.add("tall");
    this.root.querySelector("ha-icon").setAttribute("icon", this.c.icon || "mdi:home");
    if (!this.c.expanded) { // a single click on its icon or title: the card large (expand: a fuller card for it)
      for (const s of [".icon", ".title"]) this.root.querySelector(s).addEventListener("click", (e) => { e.stopPropagation(); this.open(); });
      card.classList.add("expandable");
    }
    if (this.c.inside && !window.loadCardHelpers) { // one of her cards inside this frame
      const [tag, conf] = this.c.inside, el = document.createElement(tag);
      try { el.setConfig?.(conf || {}); } catch (e) { el.textContent = `${tag}: ${e.message}`; }
      this.insideEl = el; this.root.querySelector(".inner").appendChild(el);
    }
    if (this.c.collapsible && !this.c.expanded) { // the fold: the card to its head and controls, and back
      card.classList.add("collapsible");
      this.folded = localStorage.getItem(`nina-fold-${this.c.scene}`) === "1";
      this.root.querySelector(".fold").addEventListener("click", (e) => {
        e.stopPropagation(); this.folded = !this.folded;
        localStorage.setItem(`nina-fold-${this.c.scene}`, this.folded ? "1" : "0"); this.showView();
      });
    }
    this.root.querySelector(".title").textContent = this.c.title || "";
    this.root.querySelector(".sub").textContent = this.c.subtitle || "";
    for (const s of this.c.swatches || []) {
      const b = document.createElement("button");
      b.className = "sw"; b.title = s.name; b.style.background = s.color;
      b.addEventListener("click", () => this.say(s.say || `make the bedroom light ${s.name}`));
      this.root.querySelector(".swatches").appendChild(b);
    }
    SCENES.then((sc) => {
      this.scene = sc;
      const n = sc.frames[this.c.scene] || 1;
      const bg = this.root.querySelector(".bg");
      for (let i = 1; i <= n; i++) {
        const im = document.createElement("img");
        im.src = `${ASSETS}scenes/${this.c.scene}/${i}.webp`; im.alt = ""; im.loading = "lazy";
        if (this.c.focus) im.style.objectPosition = this.c.focus; // the crop's centre: on a small card, the scene's object, not her face
        bg.appendChild(im);
      }
      this.play(); // as in the review: the first frame, a pause, the next
      this.tools = this.c.tools || Object.entries(sc.tools).filter(([, s]) => s === this.c.scene).map(([t]) => t);
    });
    if (this.c.card && window.loadCardHelpers) this.inner(this.c.card);
    bus.start();
    this.showView();
  }
  async open() {
    const { expand, card } = await EXPAND;
    const conf = { ...this.c, compact: false, controls_only: false, expanded: true, focus: undefined, height: "min(78vh, 560px)", card: this.c.expand || this.c.card };
    delete conf.expand;
    if (this.c.expand_inside && !window.loadCardHelpers) { // her card inside the large one, instead of the lines
      conf.inside = this.c.expand_inside; delete conf.expand_inside; delete conf.view; delete conf.empty;
    }
    expand(card("nina-domain-card", conf));
  }
  async inner(conf) {
    const helpers = await window.loadCardHelpers?.();
    if (!helpers) return;
    this.child = helpers.createCardElement(conf);
    if (this._hass) this.child.hass = this._hass;
    this.root.querySelector(".inner").appendChild(this.child);
  }
  set hass(h) {
    this._hass = h;
    if (this.child) this.child.hass = h;
    for (const id of this.c.entities || []) { // a watched entity changed: the card blooms with its new state
      const st = h.states[id];
      if (!st) continue;
      this.seen ||= {};
      const key = st.state + JSON.stringify(st.attributes?.hs_color || st.attributes?.color_temp_kelvin || st.attributes?.brightness || "");
      if (this.seen[id] !== undefined && this.seen[id] !== key) {
        const name = st.attributes?.friendly_name || id;
        this.cue({ name: "@entity", result: { text: `${name}: ${st.state === "on" ? "on" : st.state}` } }, true);
      }
      this.seen[id] = key;
    }
  }
  // showView: her context lines whose keys match config view (her own screens: no Home Assistant card inside)
  showView() {
    if ((!this.c.view && !this.c.empty) || this.child || this.insideEl || window.loadCardHelpers) return; // inside Home Assistant: its own card; one of hers inside
    const re = this.c.view ? new RegExp(this.c.view) : null, box = this.root.querySelector(".inner");
    // her stations (music.stations) on any card of the music's scene, whatever its view (the Home Assistant plugin's
    // Radio card names only the players): her Radio card's tiles (the user, 2026-12-03)
    const ls = re ? (bus.view || []).filter((l) => re.test(l.key) || (this.c.scene === "music" && l.key === "music.stations")) : [];
    // her stations only on the card opened large (the Music page, a tap), under its controls: on Home the card is the
    // control (the user, 2026-12-03: focus on control; there may be no station, or many)
    const ctl = !!this.c.controls_only; // only its controls, what plays in its subtitle (the Radio on Home)
    const lines = ctl ? [] : ls.filter((l) => l.key !== "music.stations"), st = ctl || this.c.compact || this.folded ? [] : ls.filter((l) => l.key === "music.stations" && l.items?.length);
    const fold = this.root.querySelector(".fold"); // its glyph: a bar folds it, a square opens it
    fold.innerHTML = this.folded ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>'
      : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 17h12"/></svg>';
    fold.title = this.folded ? "Open" : "Fold"; fold.setAttribute("aria-label", fold.title);
    if (this.c.scene === "music" && !this.c.compact) { // what plays, in its subtitle (her stations' playing one), else as configured
      const on = ls.find((l) => l.key === "music.stations")?.items?.find((it) => it.playing);
      this.root.querySelector(".sub").textContent = on ? `▶ ${on.text}` : (this.c.subtitle || "");
    }
    box.replaceChildren(...lines.slice(0, this.c.compact || this.folded ? 2 : 12).map((l) => {
      if (/^timer\./.test(l.key) && Array.isArray(l.items)) return this.timersOf(l); // her timers: a list, each counting down
      if (l.key === "music.stations" && Array.isArray(l.items)) return this.stationsOf(l); // her stations: tiles, a tap plays one
      if (Array.isArray(l.items) && !this.c.compact) return this.listOf(l); // a list: numbered, from the top, each with its time
      const d = document.createElement("div"), i = l.text.indexOf(":");
      d.className = "vl";
      if (i > 0 && i < 40) { const b = document.createElement("b"); b.textContent = l.text.slice(0, i); d.append(b, l.text.slice(i)); }
      else d.textContent = l.text;
      return d;
    }));
    if (this.c.scene === "timers") { // the count in its subtitle; none: as configured
      const n = ls.filter((l) => /^timer\./.test(l.key)).reduce((a, l) => a + (l.items?.length || 0), 0);
      this.root.querySelector(".sub").textContent = n ? `${n} set` : (this.c.subtitle || "");
    }
    if (!ls.length && this.c.empty && !this.folded && !ctl) { const d = document.createElement("div"); d.className = "vl"; d.textContent = this.c.empty; box.replaceChildren(d); }
    if (this.c.scene === "music") box.append(this.musicButtons()); // the radio's buttons, as Home Assistant's media card had
    for (const l of st) box.append(this.stationsOf(l)); // then her stations, under the controls
  }
  // stationsOf: her stations (her panel's music.stations: the four played last, then by the taste's belief now) as small
  // tiles in a grid: its name, its genre, played lately or liked, the one playing lit; a tap plays it (music_play: her
  // music rules, as if its name were said). Compact (Home): the first six.
  stationsOf(l) {
    const grid = document.createElement("div"); grid.className = "vl stations";
    for (const it of l.items.slice(0, 12)) {
      const b = document.createElement("button"); b.type = "button"; b.className = "st" + (it.playing ? " on" : "");
      const mark = it.playing ? "▶ playing" : it.recent ? "lately" : it.p >= 0.6 ? "♥ liked" : it.p && it.p < 0.4 ? "skipped" : "";
      b.innerHTML = `<span class="n"></span><span class="g"></span>`;
      b.querySelector(".n").textContent = it.text;
      b.querySelector(".g").textContent = [it.genre && it.genre !== "gx" ? it.genre : "", mark].filter(Boolean).join(" · ");
      b.title = `Play ${it.text}`;
      b.addEventListener("click", (ev) => {
        ev.stopPropagation(); b.disabled = true; b.classList.add("asked");
        fetch(`${bus.panel}/api/do`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "music_play", arg: it.text }) })
          .then((r) => r.json()).then((r) => { if (r?.error) b.title = r.error; }).catch(() => {}).finally(() => { b.disabled = false; setTimeout(() => b.classList.remove("asked"), 1500); });
      });
      grid.append(b);
    }
    return grid;
  }
  // timersOf: her timers (her panel's timer.nina line, nina-live timers.Host.Items) as a list, each with its time left (a
  // countdown, ticking each second), when it comes back, or what it waits for (the user, 2026-12-02: two or three timers,
  // a list, not a line)
  timersOf(l) {
    const wrap = document.createElement("div"); wrap.className = "vl timers";
    const ol = document.createElement("ul");
    const left = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor(s / 60) % 60).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
    const rows = [];
    const when = (it) => { const t = it.at ? Date.parse(it.at) : NaN; return isNaN(t) || t < 946684800000 ? Infinity : t; };
    for (const it of [...l.items].sort((a, b) => when(a) - when(b))) { // the next to ring first
      const li = document.createElement("li"), t = document.createElement("span"), m = document.createElement("span");
      t.className = "what"; t.textContent = it.text; m.className = "left";
      const at = it.at ? new Date(it.at) : null, ok = at && !isNaN(at) && at.getFullYear() > 2000;
      rows.push(() => { m.textContent = it.when ? (ok ? `${it.when} · next ${at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : it.when) : ok ? left(at - Date.now()) : ""; });
      li.append(t, m); ol.append(li);
    }
    const tick = () => rows.forEach((f) => f());
    tick(); clearInterval(this.tTimers); this.tTimers = setInterval(() => (wrap.isConnected ? tick() : clearInterval(this.tTimers)), 1000);
    wrap.append(ol); return wrap;
  }
  // listOf: a to-do list line with its items: its name, then its items numbered in the list's order, each with when it
  // was put there (the time alone today, else the day) and its due day
  listOf(l) {
    const wrap = document.createElement("div"); wrap.className = "vl list";
    const h = document.createElement("b"); h.textContent = l.text.slice(0, Math.max(0, l.text.indexOf(":"))) || "List"; wrap.append(h);
    if (!l.items.length) { const e = document.createElement("div"); e.className = "none"; e.textContent = "nothing on it"; wrap.append(e); return wrap; }
    const ol = document.createElement("ol");
    const when = (iso) => {
      const d = new Date(iso); if (!iso || isNaN(d) || d.getFullYear() < 2000) return "";
      return new Date().toDateString() === d.toDateString() ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : d.toLocaleDateString([], { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    };
    for (const it of l.items) {
      const li = document.createElement("li"), t = document.createElement("span"), m = document.createElement("span");
      t.textContent = it.text; m.className = "at";
      m.textContent = [when(it.at), it.due ? "due " + new Date(it.due + "T12:00").toLocaleDateString([], { day: "numeric", month: "short" }) : ""].filter(Boolean).join(" · ");
      li.append(t, m); ol.append(li);
    }
    wrap.append(ol); return wrap;
  }
  // musicButtons: her music rules' verbs from the card (her panel's music action): something, again, stop, quieter, louder
  musicButtons() {
    const svg = (p) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
    const all = [["something", "Play something", svg('<path d="M7 5l12 7-12 7z" fill="currentColor"/>')],
      ["again", "The usual again", svg('<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/>')],
      ["stop", "Stop", svg('<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor"/>')],
      ["quieter", "Quieter", svg('<path d="M6 12h12"/>')],
      ["louder", "Louder", svg('<path d="M6 12h12M12 6v12"/>')]];
    const row = document.createElement("div"); row.className = "mbtns";
    for (const [verb, label, icon] of (this.c.compact ? all.filter(([v]) => v === "something" || v === "stop") : all)) {
      const b = document.createElement("button"); b.type = "button"; b.title = label; b.setAttribute("aria-label", label); b.innerHTML = icon;
      b.addEventListener("click", (ev) => {
        ev.stopPropagation(); b.disabled = true;
        fetch(`${bus.panel}/api/do`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "music", arg: verb }) })
          .then((r) => r.json()).then((r) => { if (r?.error) b.title = `${label}: ${r.error}`; }).catch(() => {}).finally(() => (b.disabled = false));
      });
      row.append(b);
    }
    return row;
  }
  connectedCallback() { bus.cards.add(this); this.showView?.(); }
  disconnectedCallback() { bus.cards.delete(this); }
  getCardSize() { return 2; }
  say(text) {
    fetch(`${bus.panel}/api/do`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "type", arg: text }) }).catch(() => {});
  }
  // play: the scene's frames in turn (the first, a pause, the next…), held on the last
  play() {
    const imgs = [...this.root.querySelectorAll(".bg img")];
    (this.tSteps || []).forEach(clearTimeout);
    const step = (this.c.frame_seconds || 4) * 1000;
    imgs.forEach((x, i) => x.classList.toggle("on", i === 0));
    this.tSteps = imgs.slice(1).map((im, i) => setTimeout(() => imgs.forEach((x) => x.classList.toggle("on", x === im)), (i + 1) * step));
  }
  // cue: one of her tools: bloom (the scene replayed, her words), then collapse into the icon
  cue(e, entity) {
    if (!entity && !this.tools?.includes(e.name)) return;
    const card = this.root.querySelector("ha-card");
    const text = e.result?.text || "";
    this.root.querySelector(".caption").textContent = text;
    clearTimeout(this.tEnd);
    card.classList.add("bloom");
    this.play();
    const n = this.root.querySelectorAll(".bg img").length;
    this.tEnd = setTimeout(() => { card.classList.remove("bloom"); if (e.args?.intent !== "QUERY") this.mark(e, text); }, // a query says nothing of its own (its list is hers): the card keeps what is set
      Math.max(this.c.show_seconds * 1000, n * (this.c.frame_seconds || 4) * 1000 + 1500));
  }
  // mark: what the collapse leaves on the icon; a timer counts down to its end
  mark(e, text) {
    const icon = this.root.querySelector(".icon"), badge = this.root.querySelector(".badge");
    clearInterval(this.tCount); clearTimeout(this.tMark);
    this.root.querySelector(".sub").textContent = text.length > 60 ? text.slice(0, 57) + "…" : text;
    let mins = +e.args?.minutes || 0;
    const intent = e.args?.intent || "SET";
    if (intent === "ALARM" && /^\d{1,2}:\d{2}$/.test(e.args?.at || "")) { // an alarm: the countdown to its clock time (today, else tomorrow)
      const [h, m] = e.args.at.split(":").map(Number), t = new Date();
      t.setHours(h, m, 0, 0);
      if (t <= new Date()) t.setDate(t.getDate() + 1);
      mins = (t - Date.now()) / 60000;
    }
    if (this.c.countdown && mins > 0 && (intent === "SET" || intent === "ALARM")) {
      const end = Date.now() + mins * 60000;
      icon.classList.add("mark");
      const tick = () => {
        const s = Math.max(0, Math.round((end - Date.now()) / 1000));
        badge.textContent = s >= 3600 ? `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
        if (!s) { clearInterval(this.tCount); badge.textContent = ""; icon.classList.remove("mark"); }
      };
      tick(); this.tCount = setInterval(tick, 1000);
      return;
    }
    icon.classList.add("mark");
    this.tMark = setTimeout(() => icon.classList.remove("mark"), 10 * 60 * 1000); // a recent act: marked ten minutes
  }
}
customElements.define("nina-domain-card", NinaDomainCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: "nina-domain-card", name: "Nina's domain", description: "A card in Nina's look: its scene behind it, blooming when she uses the domain." });
