// Nina's narration card, "what I am doing and why" (acasa ha-ui, 2026-12-01; narration Part B, subject
// s-968cccb5). One or two plain sentences per chain of her domain models (a request and what came of it; a
// reading and what she concluded), told as it happens by a local model; a refusal, a doubt, a held request and
// a surprise said as such. Each sentence opens (a tap) to the rules and the trace rows it came from: that link
// is the accountability. Fed by her panel's "narration" events (sticky: a page loading gets the last chains).
//
//   type: custom:nina-narration-card
//   max: 8                 # sentences shown (default 8)
//   height: 360px          # optional
//
// Her panel is NINA_PANEL on her own pages (fix/panel-origin: never another Nina's on 8770), else :8770.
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

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const hm = (at) => new Date(at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const KIND = { refusal: "refused", held: "held", surprise: "surprise", doubt: "doubt" };

class NinaNarrationCard extends HTMLElement {
  setConfig(c) {
    this.c = Object.assign({ max: 8 }, c);
    if (this.root) return;
    this.root = this.attachShadow({ mode: "open" });
    this.root.innerHTML = `
<style>
  :host { display: block; }
  ha-card { position: relative; overflow: hidden; padding: 12px 14px; box-sizing: border-box; background: #14100e; color: #fff; border: 0; }
  .head { display: flex; align-items: baseline; gap: 10px; }
  .title { font-weight: 600; letter-spacing: .01em; }
  .sub { font-size: .8em; color: rgba(255,255,255,.6); margin-left: auto; }
  ol { list-style: none; margin: 8px 0 0; padding: 0; overflow-y: auto; }
  li { margin: 0 0 8px; padding: 6px 8px; border-radius: 8px; background: rgba(255,255,255,.04); cursor: pointer; }
  li:hover { background: rgba(255,255,255,.08); }
  li .at { font-size: .75em; opacity: .6; margin-right: 6px; font-variant-numeric: tabular-nums; }
  li .tag { font-size: .7em; font-weight: 600; padding: 1px 6px; border-radius: 999px; margin-right: 6px; background: #d97757; }
  li .tag.surprise { background: #b0558f; } li .tag.held { background: #8a7a3c; } li .tag.batch { background: #44607a; }
  li .text { line-height: 1.35; }
  li .why { display: none; margin-top: 6px; font-size: .8em; line-height: 1.35; color: rgba(255,255,255,.82); }
  li.open .why { display: block; }
  .why h4 { margin: 6px 0 2px; font-size: .85em; font-weight: 600; opacity: .8; }
  .why .rule, .why .row { margin: 2px 0; padding-left: 8px; border-left: 2px solid rgba(217,119,87,.6); word-break: break-word; }
  .why .row { border-left-color: rgba(255,255,255,.25); font-family: ui-monospace, monospace; font-size: .92em; }
  .why .seq { opacity: .55; margin-right: 4px; }
  .empty { opacity: .6; font-size: .9em; margin-top: 8px; }
  .foot { font-size: .72em; opacity: .5; margin-top: 4px; }
</style>
<ha-card>
  <div class="head"><span class="title">What I am doing and why</span><span class="sub"></span></div>
  <ol></ol>
  <div class="empty">Nothing yet: when a rule of the home fires, I tell it here.</div>
  <div class="foot"></div>
</ha-card>`;
    if (this.c.height) this.root.querySelector("ol").style.maxHeight = this.c.height;
    this.items = [];
    this.opened = new Set();
  }

  connectedCallback() {
    if (this.started) return;
    this.started = true;
    const panel = globalThis.NINA_PANEL || (location.protocol === "https:" ? `https://${location.hostname}` : `http://${location.hostname}:8770`);
    fetch(`${panel}/api/state`).then((r) => r.json()).then((s) => { // the last chains, sticky on her panel
      const n = s.facts?.narration;
      if (n && !this.items.length) this.take(n);
    }).catch(() => {});
    ninaStream(panel).addEventListener("ev", (m) => {
      const e = JSON.parse(m.data);
      if (e.ev === "narration") this.take(e);
    });
  }

  take(e) {
    if (Array.isArray(e.history) && e.history.length) this.items = e.history.slice();
    else if (e.item) this.items.push(e.item);
    this.meta = { model: e.model, resident: e.resident_chars };
    this.draw();
  }

  draw() {
    const ol = this.root.querySelector("ol");
    const items = this.items.slice(-this.c.max).reverse(); // the newest first
    this.root.querySelector(".empty").style.display = items.length ? "none" : "";
    const last = this.items[this.items.length - 1];
    this.root.querySelector(".sub").textContent = last ? `${last.lag_s.toFixed(1)} s behind` : "";
    this.root.querySelector(".foot").textContent = this.meta?.model ? `told on this machine by ${this.meta.model}` : "";
    ol.innerHTML = items.map((t) => {
      const key = `${t.seq_from}-${t.seq_to}`;
      const tags = (KIND[t.kind] ? `<span class="tag ${esc(t.kind)}">${KIND[t.kind]}</span>` : "")
        + (t.batched ? `<span class="tag batch" title="the model was behind: ${t.chains} chains told together">${t.chains} together</span>` : "");
      const rules = (t.rules || []).map((r) => `<div class="rule"><b>${esc(r.domain)}</b> · ${esc(r.entry || r.name)}</div>`).join("");
      const rows = (t.rows || []).map((r) => `<div class="row"><span class="seq">#${r.seq} ${hm(r.at)}</span>${esc(r.text)}</div>`).join("");
      return `<li data-k="${key}" class="${this.opened.has(key) ? "open" : ""}">
        <span class="at">${hm(t.at)}</span>${tags}<span class="text">${esc(t.text)}</span>
        <div class="why">${rules ? `<h4>The rules that fired</h4>${rules}` : ""}<h4>The trace rows (#${t.seq_from}–${t.seq_to})</h4>${rows}</div></li>`;
    }).join("");
    ol.querySelectorAll("li").forEach((li) => li.addEventListener("click", () => {
      const k = li.dataset.k;
      this.opened.has(k) ? this.opened.delete(k) : this.opened.add(k);
      li.classList.toggle("open");
    }));
  }

  getCardSize() { return 4; }
}

if (!customElements.get("nina-narration-card")) customElements.define("nina-narration-card", NinaNarrationCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: "nina-narration-card", name: "Nina's narration", description: "What I am doing and why: her domain models' chains told as they happen, each opening to its rules and trace rows." });
