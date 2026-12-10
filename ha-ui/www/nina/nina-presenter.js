// nina-presenter.js (acasa ha-ui, 2026-12-02; nina-live docs/design/screens-presenter.md): her screens' one state and
// the only thing that talks to her panel. Views (her card: her face and the chat; her pages; the cards) render it and
// send it intents; they keep none of it, so a view made again (her screen turned portrait ⇄ landscape, without a
// reload) shows the same conversation, the same card open and the same glyphs. Her Android app runs the same file in
// its WebView: NinaApp is the platform's side there (her audio, her voice), this device's audio (remote) the browser's.
//
//   hub     the conversation, her status and prefs, her persona, the events of her panel (one stream a page)
//   screen  what her screen shows over her face: the tools' cards (guests), the one open, the stage (videos, photos,
//           the weather), for her screen's card (config shared: her shell's)
//   remote  this device's own microphone and speaker (a screen away from her: the place, never the layout)

import { hushKeeper } from "./nina-hush.js";

export const ninaStream = (panel) => ((window.__ninaStreams ||= {})[panel] ||= (() => {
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

export const hub = window.__ninaHub || (window.__ninaHub = {
  msgs: [], status: null, prefs: null, cards: new Set(), started: false, said: "", nina: null, panel: null,
  persona: null, // Nina's persona now (her temperament: the panel's persona events)
  personas: null, // who can be here and who is (the panel's personas events: persona-plugin s-76e348cd)
  surprises: null, // {unseen, open}: surprises she has not told about; the domains' records still open
  cue(what) { this.cards.forEach((c) => c.scene?.(what)); }, // a tool, a new persona, a surprise: its scene (scenes.json), where the card shows scenes
  // what this screen plays stops while the person and she talk (her panel's hush), and goes on when she sleeps
  // (continue): the cards' stage players, one keeper for the page (nina-hush.js)
  keeper() { return (this.hushK ||= hushKeeper()); },
  hushEv(on) {
    const k = this.keeper();
    if (on) k.hush([...this.cards].flatMap((c) => c.stagePlayers?.(k) || []));
    else k.continue();
    this.cards.forEach((c) => c.stageAudio?.()); // a video held by the hush is still the screen's program: its sound counts
  },
  talkUntil: 0, // with her voice off: her face "speaks" her text reply until then (as long as saying it would take)
  quietTalk(text) { if (this.prefs && this.prefs.voice === false && text) this.talkUntil = Math.max(this.talkUntil, Date.now() + Math.min(20000, 600 + text.length * 65)); },
  // one render per frame at most, and at most ~8 a second while her words stream (each render rebuilds
  // the chat: per word, the Fire 7's Chromium 100 dropped a quarter of its frames, 2026-11-27)
  emit() {
    if (this.pending) return;
    const due = Math.max(0, (this.last || 0) + 120 - Date.now());
    this.pending = setTimeout(() => requestAnimationFrame(() => {
      this.pending = 0; this.last = Date.now(); this.cards.forEach((c) => c.render());
    }), due);
  },
  viewer: null, // {angle, distance, elevation, at}: where the person is (the radar's reading)
  presence: null, // {present, near, inReach}: the radar's (sensor.nina_viewer): someone in reach, she attends
  look(v) { this.viewer = Object.assign({}, v, { at: Date.now() }); },
  cur: null,        // the person's turn as it is heard: {cls, parts: [{seq, text, final}]}, until the turn goes to her
  listening: null,  // an utterance open (its seq): the dots, until its words come
  tent: new Set(),  // utterances over her voice: shown only once they are a barge-in
  part(seq) {
    // a new utterance while the open bubble is no longer the last (her words, a note came after it): the open one
    // is closed where it stands (its utterances kept, so a late final still corrects it) and the new one starts
    // at the end, in the order spoken (Pascal, 2026-11-28: a later utterance had joined a bubble above her reply)
    if (this.cur && this.msgs[this.msgs.length - 1] !== this.cur && !this.cur.parts.some((x) => x.seq === seq)) {
      if (this.cur.parts.some((x) => x.text)) {
        this.closed ||= new Map();
        this.cur.parts.forEach((x) => { x.final = true; this.closed.set(x.seq, this.cur); });
        this.cur.live = false; this.joined(); this.split = this.cur;
      } else this.msgs = this.msgs.filter((m) => m !== this.cur); // nothing shown yet: no empty bubble left behind
      this.cur = null;
    }
    if (!this.cur) { this.cur = { cls: "user", text: "", parts: [], t: Date.now(), live: true }; this.msgs.push(this.cur); if (this.msgs.length > 50) this.msgs.shift(); }
    let p = this.cur.parts.find((x) => x.seq === seq);
    if (!p) { p = { seq, text: "", final: false }; this.cur.parts.push(p); }
    return p;
  },
  // her name alone wakes her at the sound's end, and its turn comes before its transcript (~1.5 s): the turn's bubble
  // is that sound's, so the transcript corrects it ("Nina" → "Hey Nina") and is not a second one (the user,
  // 2026-12-01: always "Nina Nina" or "Nina Hey Nina")
  bare: null,       // such a sound's seq, until its turn
  bareText: null,   // {text, t}: such a transcript, now in its bubble: what follows the name in it comes as a turn too
  bareRest(t) {     // the turn's words are some of that transcript's, in order (no look at which: any language)
    const b = this.bareText, words = (x) => x.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
    if (!b || Date.now() - b.t > 15000) return false;
    const all = words(b.text), w = words(t);
    let i = 0;
    for (const x of all) if (x === w[i]) i++;
    if (!w.length || i < w.length || w.length >= all.length) return false;
    this.bareText = null;
    return true;
  },
  joined() { if (this.cur) this.cur.text = this.cur.parts.map((p) => p.text).filter(Boolean).join(" "); },
  drop(seq) { // an utterance that was not the person's words (her echo, a phantom name, kept local asleep)
    if (this.listening === seq) this.listening = null;
    if (this.cur) {
      this.cur.parts = this.cur.parts.filter((p) => p.seq !== seq);
      if (!this.cur.parts.length) { this.msgs = this.msgs.filter((m) => m !== this.cur); this.cur = null; } else this.joined();
    }
    this.emit();
  },
  add(cls, text) {
    if (!text || !text.trim()) return null;
    const m = { cls, text: text.trim(), t: Date.now() };
    this.msgs.push(m);
    if (this.msgs.length > 50) this.msgs.shift();
    this.emit();
    return m;
  },
  // history: the conversation's events her panel kept (turns, her replies) as the chat's bubbles, oldest first
  history(evs) {
    const msgs = [];
    for (const e of evs) {
      const t = (e.at || 0) * 1000 || Date.now();
      if (e.ev === "turn") {
        if (e.note || /^SAY: /.test(e.text || "")) continue; // a task's note (and an older log's narration turn): not a bubble of the person's
        const x = String(e.text || "").replace(/^\((You were|You are)[^)]*\)\n/, "").trim();
        if (x) msgs.push({ cls: "user", text: x, t });
      } else if (e.ev === "reply_done" && String(e.said || "").trim()) msgs.push({ cls: "nina", text: e.said.trim(), t });
      else if (e.ev === "explanation" && String(e.text || "").trim()) msgs.push({ cls: "nina", text: e.text.trim(), t });
    }
    this.msgs = msgs.slice(-50);
    this.emit();
  },
  // screenFrom: what her screens showed, as her panel kept it (/api/state's facts.screen): shown again by a page starting
  // with nothing shown, when it is recent (half an hour)
  screenFrom(sc) {
    const s = this.screen;
    if (!sc || this.screenRestored || s.stg || s.openGuest || Object.keys(s.guests || {}).length) return;
    this.screenRestored = true;
    if (!sc.at || Date.now() / 1000 - sc.at > 1800) return;
    // a stage shown again after her start comes back still: nothing plays until the person or she plays it (the
    // maintainer, 2026-12-10: her phone put YouTube on at each restart, and its sound sent her to sleep as another
    // program). The record says so itself, also while it is kept for later (beside her pages): not playing.
    s.guests = sc.guests || {}; s.openGuest = sc.openGuest || null;
    s.stg = sc.stg ? { ...sc.stg, playing: false, still: true } : null;
    this.cards.forEach((c) => c.c?.shared && c.restore?.());
  },
  // saveScreen: what her screen shows, told to her panel (/api/screen), half a second after the last change
  saveScreen() {
    clearTimeout(this.saveT);
    this.saveT = setTimeout(() => {
      const s = this.screen, stg = s.stg ? { what: s.stg.what, o: s.stg.o || {}, min: !!s.stg.min } : null;
      fetch(this.panel + "/api/screen", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guests: s.guests || {}, openGuest: s.openGuest || null, stg }) }).catch(() => {});
    }, 500);
  },
  start(panel) {
    if (this.started) return;
    this.started = true; this.panel = panel;
    const stream = ninaStream(panel);
    const connect = () => { // her state, at the start and on each reconnect
      fetch(panel + "/api/state").then((r) => r.json()).then((s) => { this.prefs = s.prefs; this.settings = s.facts?.settings || null; this.status = s.status; this.persona = s.facts?.persona?.artwork || this.persona; this.personas = s.facts?.personas || this.personas; this.surprises = s.facts?.surprises || this.surprises; this.emit(); this.screenFrom(s.facts?.screen); })
        .catch(() => { this.status = null; this.emit(); });
    };
    // the conversation so far (her panel's /api/conversation): a page starting shows it, as a screen that was there would
    fetch(panel + "/api/conversation").then((r) => r.json()).then((evs) => { if (!this.msgs.length && Array.isArray(evs)) this.history(evs); }).catch(() => {});
    {
      const es = stream;
      es.addEventListener("status", (m) => { this.status = JSON.parse(m.data); this.emit(); });
      es.addEventListener("ev", (m) => {
        const e = JSON.parse(m.data);
        switch (e.ev) {
          case "photos_pick": // add_photos (nina-live services/google): the Picker's QR until it ends
            this.pick = e.state === "open" ? e : e.state === "copying" ? Object.assign({}, this.pick, { copying: true }) : null;
            if (e.state !== "open" && e.state !== "copying") this.pickNote = { at: Date.now(),
              text: e.state === "done" ? `${e.copied || 0} photo${e.copied === 1 ? "" : "s"} added to ${e.album || "her album"}` :
                e.state === "expired" ? "the photo picker expired: ask again" : e.state === "cancelled" ? "the photo picker closed" :
                "the photos were not added: " + (e.error || e.state) };
            this.emit(); break;
          case "typed": this.add("user", e.text); break;
          case "hush": case "continue": this.hushEv(e.ev === "hush"); break;
          case "bare_name": this.bare = e.seq; this.bareText = null; break;
          case "vad_start": if (e.tentative) this.tent.add(e.seq); else { this.listening = e.seq; this.emit(); } break;
          case "vad_end": if (this.listening === e.seq) setTimeout(() => { if (this.listening === e.seq) { this.listening = null; this.emit(); } }, 2500); break;
          case "barge_duck": this.tent.delete(e.seq); this.listening = e.seq; this.emit(); break; // a voice over hers: shown from now on
          case "interim":
            if (this.tent.has(e.seq) || !e.text || this.closed?.has(e.seq)) break; // a closed utterance: no new bubble
            if (/^\W*nina\W*$/i.test(e.text.trim()) && /['"‘’“”()]/.test(e.text)) break; // noise transcribed as her name in quotes ('Nina'): not words (it often gets no final to drop it)
            { const p = this.part(e.seq); if (!p.final) { p.text = e.text.trim(); this.listening = null; this.joined(); this.emit(); } }
            break;
          case "heard":
            if (e.tentative) break; // over her voice: echo or barge_in decide
            if (this.closed?.has(e.seq)) { // late: its turn closed the bubble already: the corrected words there (the tablet showed both, 2026-11-27)
              const m = this.closed.get(e.seq);
              if (m.bare && e.text?.trim()) this.bareText = { text: e.text, t: Date.now() };
              if (e.text?.trim() && m.parts?.length === 1) { m.parts[0].text = e.text.trim(); m.text = e.text.trim(); this.emit(); }
              break;
            }
            if (e.late && !this.cur?.parts.some((p) => p.seq === e.seq)) break; // late, and no bubble of its own: nothing new to show
            if (!e.text || !e.text.trim()) { // an empty final (Gemini's transcriber takes back what it wrote at times):
              const p = this.cur?.parts.find((x) => x.seq === e.seq); // the words shown while the person spoke stand, as the ears keep them
              if (p && p.text) { p.final = true; if (this.listening === e.seq) this.listening = null; this.joined(); this.emit(); }
              else this.drop(e.seq); // nothing was shown: no words, no bubble
              break;
            }
            if (/^\W*nina\W*$/i.test(e.text.trim()) && /['"‘’“”()]/.test(e.text)) { this.drop(e.seq); break; } // a noise transcribed as her name in quotes ('Nina'): no turn follows, no bubble
            { const p = this.part(e.seq); p.text = e.text.trim(); p.final = true; if (this.listening === e.seq) this.listening = null; this.joined(); this.emit(); }
            break;
          case "barge_in": { this.tent.delete(e.seq); const p = this.part(e.seq); p.text = (e.heard || "").trim(); p.final = true; this.joined(); this.emit(); break; }
          case "echo": case "phantom_name": case "asleep_local": this.tent.delete(e.seq); this.drop(e.seq); break;
          case "asleep_ignored": if (e.seq) { this.tent.delete(e.seq); this.drop(e.seq); } break; // asleep, words not for her: not drawn (the user, 2026-12-08)
          case "aside": if (this.cur) { this.cur.cls = "user aside"; this.cur.live = false; this.cur = null; this.emit(); } break;
          case "turn":
            if (e.note) { // a NOTE (a task's result): she says it herself next, so the raw note only when her voice is off
              const speaks = window.NinaApp ? window.NinaApp.get("voice") : !!this.prefs?.voice;
              if (!speaks) this.add("note", e.text.replace(/^NOTE \((\w+)\): /, ""));
            }
            else if (!e.typed_shown) {
              const t = e.text.replace(/^\((You were|You are)[^)]*\)\n/, "").trim(), last = this.msgs[this.msgs.length - 1];
              if (this.cur && t) { // heard as it was spoken: the turn's text settles it (her echo stripped, utterances joined)
                this.closed ||= new Map(); // a late transcript of these utterances corrects this bubble, not a new one
                this.cur.parts.forEach((p) => this.closed.set(p.seq, this.cur));
                if (this.closed.size > 200) this.closed = new Map([...this.closed].slice(-100));
                const norm = (x) => x.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
                let tt = t; // a bubble closed above her reply (part) holds this turn's first words: not repeated here
                if (this.split && norm(t).startsWith(norm(this.split.text))) tt = t.split(/\s+/).slice(this.split.text.split(/\s+/).length).join(" ") || t;
                if (norm(this.cur.parts.map((p) => p.text).join(" ")) !== norm(tt)) this.cur.parts = [{ seq: 0, text: tt, final: true }];
                this.cur.parts.forEach((p) => (p.final = true));
                this.cur.live = false; this.joined(); this.cur = null; this.listening = null; this.emit();
              } else if (t && this.bare != null) { // her name alone: its transcript is still to come
                const m = this.add("user", t);
                m.parts = [{ seq: this.bare, text: m.text, final: true }]; m.bare = true;
                (this.closed ||= new Map()).set(this.bare, m);
              } else if (t && this.bareRest(t)) { /* the words after her name: in her name's bubble already */
              } else if (t && !(last && last.cls === "user" && last.text === t && Date.now() - last.t < 5000)) this.add("user", t); // a typed line: shown already; empty: only her note
            }
            if (!e.note) this.bare = null;
            this.nina = null; this.said = ""; this.split = null; break;
          case "said":
            this.said += e.text;
            if (!this.nina) this.nina = this.add("nina", this.said); else { this.nina.text = this.said.trim(); this.emit(); }
            break;
          case "reply_done":
            this.quietTalk(e.said || this.said);
            if (!this.nina && e.said) this.add("nina", e.said); else if (this.nina) { this.nina.text = (e.said || this.said).trim(); this.emit(); }
            this.nina = null; this.said = ""; break;
          case "explanation": // her explanation, ready: on the card her narrate tool opened and in the chat at once, read aloud
            // by her second voice when the floor is free (or not at all: the screen keeps it)
            this.cards.forEach((c) => c.explained?.(e.text || ""));
            if (String(e.text || "").trim()) this.add("nina", e.text.trim());
            break;
          case "prefs": this.prefs = e.prefs; this.emit(); break;
          case "personas": this.personas = e; this.emit(); break;
          case "persona":
            try { if (e.artwork) localStorage.setItem("nina.persona", e.artwork); } catch { /* no storage */ }
            if (e.artwork && e.artwork !== this.persona) { const had = this.persona; this.persona = e.artwork; if (had) this.cue("persona"); this.emit(); } break;
          case "surprises": { const was = this.surprises?.unseen || 0; this.surprises = { unseen: e.unseen || 0, open: e.open || 0 }; if (this.surprises.unseen > was) this.cue("surprise"); this.emit(); break; }
          case "tool": this.cue(e.name); this.cards.forEach((c) => c.guest?.(e)); break;
          case "settings": this.settings = e; this.emit(); if (e.plugins) this.cards.forEach((c) => c.plugins?.(e.plugins)); break; // a plugin in or out: ⌂ with Home Assistant's
          case "stage": this.cards.forEach((c) => c.stageEv?.(e)); break; // her screen tool: videos, photos, close, ⏮ ⏭ ⏸ ▶
          case "view": { // her context lines: her own radio's line (music.now: what plays, on every device: a host's
            // MPD, her app's player) says whether music plays; a Nina older than it: the music player's line
            const now = (e.lines || []).find((l) => l.key === "music.now")?.items?.[0];
            const ps = (e.lines || []).filter((l) => /^media_player\.music/.test(l.key));
            this.radio = now || null;
            this.musicOn = now ? !!now.state && now.state !== "off" : ps.length ? ps.some((l) => /:\s*playing/.test(l.text)) : undefined;
            this.cards.forEach((c) => c.musicFollow?.()); break;
          }
          case "album_photos": this.cards.forEach((c) => c.albumEv?.(e)); break; // an album's photos, asked for by the stage
        }
      });
      es.addEventListener("down", () => { this.status = null; this.emit(); });
      es.addEventListener("up", connect);
    }
    connect();
  },
});


// remote: this device's own microphone and speaker (her screen on a phone, through the tailnet; the
// user, 2026-11-25: talk from the phone while the room's mic is off, or from the room). Her panel's
// /api/audio WebSocket: the microphone up (s16le mono 16 kHz), her voice down (24 kHz); while on,
// she hears this device instead of the room, and speaks here instead of the room. The browser's own
// echo cancelling keeps her voice out of the phone's microphone.
const WORKLET = `registerProcessor("nina-mic", class extends AudioWorkletProcessor {
  process(ins) { const c = ins[0] && ins[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; } });`;
export const remote = {
  ws: null, mic: false, voice: false, ctx: null, stream: null, src: null, node: null, next: 0, srcs: new Set(), carry: [], panel: "",
  async audio() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    return this.ctx;
  },
  open() {
    if (this.ws && this.ws.readyState < 2) return;
    const ws = new WebSocket(this.panel.replace(/^http/, "ws") + "/api/audio");
    ws.binaryType = "arraybuffer";
    ws.onopen = () => this.sync();
    ws.onmessage = (m) => {
      if (typeof m.data === "string") {
        let j; try { j = JSON.parse(m.data); } catch { return; }
        if (j.cut) this.flush();
        // her panel's turns (fsttm-live sessions.go): she is busy with another terminal, this one waits (its place in the
        // line, the hold music), or it has her (the floor) (the user, 2026-12-02: the office's two PCs, one after the other)
        if ("hold" in j) { this.hold = j.hold ? { pos: j.pos || 1 } : null; this.holdMusic(!!this.hold); hub.emit(); }
        if ("floor" in j) { this.floor = !!j.floor; if (j.floor) { this.hold = null; this.holdMusic(false); } hub.emit(); }
        return;
      }
      this.play(m.data);
    };
    ws.onclose = () => { if (this.ws === ws) this.ws = null; if (this.mic || this.voice) setTimeout(() => this.open(), 2000); };
    this.ws = ws;
  },
  sync() { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ mic: this.mic, voice: this.voice })); },
  async toggle(panel, p) {
    this.panel = panel;
    const on = !this[p];
    const ctx = await this.audio(); // a tap: the browsers let sound start only from one
    if (p === "mic") {
      if (on) {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
        if (!this.node) await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" })));
        this.src = ctx.createMediaStreamSource(this.stream);
        this.node = new AudioWorkletNode(ctx, "nina-mic");
        const ratio = ctx.sampleRate / 16000;
        let pos = 0;
        this.node.port.onmessage = (e) => { // to 16 kHz (linear), then 20 ms frames of s16le
          const x = e.data, out = [];
          for (; pos < x.length; pos += ratio) {
            const i = Math.floor(pos), f = pos - i, a = x[i], b = i + 1 < x.length ? x[i + 1] : a;
            out.push(a + (b - a) * f);
          }
          pos -= x.length;
          this.carry.push(...out);
          while (this.carry.length >= 320) {
            const fr = this.carry.splice(0, 320), pcm = new Int16Array(320);
            for (let k = 0; k < 320; k++) pcm[k] = Math.max(-32768, Math.min(32767, Math.round(fr[k] * 32767)));
            if (this.ws?.readyState === 1 && this.mic) this.ws.send(pcm.buffer);
          }
        };
        this.src.connect(this.node);
      } else {
        this.stream?.getTracks().forEach((t) => t.stop());
        this.src?.disconnect(); this.node?.port && (this.node.port.onmessage = null); this.node?.disconnect();
        this.stream = this.src = null; this.node = null; this.carry = [];
      }
    }
    this[p] = on;
    if (!this.mic && !this.voice) { this.hold = null; this.holdMusic(false); } // it asks for her no more: no waiting
    if (this.mic || this.voice) this.open(); else this.flush();
    this.sync();
    if (!this.mic && !this.voice && this.ws) { const ws = this.ws; this.ws = null; setTimeout(() => ws.close(), 300); }
  },
  play(buf) { // her voice: 24 kHz s16le, each chunk after the last
    if (!this.voice || !this.ctx) return;
    const pcm = new Int16Array(buf), ab = this.ctx.createBuffer(1, pcm.length, 24000), ch = ab.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    const s = this.ctx.createBufferSource();
    s.buffer = ab; s.connect(this.ctx.destination);
    const t = Math.max(this.ctx.currentTime + 0.08, this.next);
    s.start(t); this.next = t + ab.duration;
    this.srcs.add(s); s.onended = () => this.srcs.delete(s);
  },
  // holdMusic: a soft tune, repeated while this terminal waits for her (as a call centre's hold), on this device's speaker
  holdMusic(on) {
    clearInterval(this.holdT); this.holdT = 0;
    if (!on || !this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 698.46], step = 0.42;
    const phrase = () => {
      const t0 = this.ctx.currentTime + 0.05;
      notes.forEach((f, i) => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0, t0 + i * step); g.gain.linearRampToValueAtTime(0.05, t0 + i * step + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + i * step + step * 0.95);
        o.connect(g); g.connect(this.ctx.destination); o.start(t0 + i * step); o.stop(t0 + (i + 1) * step);
      });
    };
    phrase(); this.holdT = setInterval(phrase, notes.length * step * 1000 + 1200);
  },
  flush() { this.srcs.forEach((s) => { try { s.stop(); } catch {} }); this.srcs.clear(); this.next = 0; },
};

window.__ninaRemote = remote; // for a look from the browser's console (and tests): this device's audio, its hold
// screen: what her screen shows over her face, kept here so a view made again (the layout turned) shows it again
hub.screen ||= { guests: {}, openGuest: null, stg: null };
