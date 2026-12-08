// nina-ui.js: her screens' look, owned by her page (the user, 2026-12-08: "plugins give only the graphical elements and
// aligned card structure, the styling and card positioning is handled in the main page"). One stylesheet every card
// adopts (her own and her plugins'), and the catalog of its elements by name: a card's content is built from these and
// brings no style of its own. nina-live docs/design/plugin-cards.md: the contract; catalog.html shows each element.
//
//   import { sheet, adopt, CATALOG } from "./nina-ui.js"     (a plugin's module: window.Nina.ui)
//   adopt(root)            a card's shadow root: her sheet first, then the card's own <style> blocks (moved into adopted
//                          sheets, in their order: the cascade as before), shared between cards of the same style
//   sheet                  her sheet (a CSSStyleSheet): her page may change it (sheet.replaceSync), every card follows

// her card's frame and its elements (moved from nina-cards.js's SCHEME, unchanged)
export const CSS = `
  /* one thin scrollbar on every card that overflows, as the weather graph's sideways one (the user, 2026-12-02) */
  * { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.22) transparent; }
  ::-webkit-scrollbar { width: 6px; height: 6px; } ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: rgba(255,255,255,.18); border-radius: 3px; }
  :host { display: block; }
  ha-card { display: block; position: relative; overflow: hidden; padding: 14px 16px; color: #fff; background: #14100e; border: 0;
            --primary-text-color: #fff; --secondary-text-color: rgba(255,255,255,.78); }
  ha-card * { text-shadow: 0 1px 3px rgba(0,0,0,.65); }
  .bg { position: absolute; inset: 0; pointer-events: none; }
  .bg img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: var(--focus, 50% 30%);
            opacity: 0; transform: scale(1.06); transition: opacity 1.6s ease, transform 9s ease-out; }
  .bg img.on { opacity: 1; transform: scale(1); }
  .bg::after { content: ""; position: absolute; inset: 0;
               background: linear-gradient(to bottom, rgba(10,8,7,.86) 0, rgba(10,8,7,.55) 45%, rgba(10,8,7,.35) 100%); }
  .body { position: relative; }
  .head { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
  .icon { width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; background: rgba(0,0,0,.38); }
  .title { font-weight: 600; font-size: 1.1em; } .sub { font-size: .85em; color: rgba(255,255,255,.78); }
  .row { display: flex; align-items: center; gap: 10px; margin: 8px 0; }
  .row label { width: 110px; flex: none; color: rgba(255,255,255,.8); font-size: .92em; }
  input, select { flex: 1; min-width: 0; font: inherit; color: #fff; background: rgba(0,0,0,.4); border: 1px solid rgba(255,255,255,.25);
                  border-radius: 10px; padding: 7px 10px; }
  select option { color: #000; }
  input[type=range] { padding: 0; accent-color: #d97757; }
  .val { width: 46px; text-align: right; font-variant-numeric: tabular-nums; }
  button { font: inherit; border: 0; border-radius: 999px; padding: 8px 16px; background: #d97757; color: #fff; cursor: pointer; }
  button.ghost { background: rgba(0,0,0,.4); }
  .dndspan { flex-wrap: wrap; }
  .dndspan input { flex: none; }
  .dndspan input[type=time] { font: inherit; color: inherit; background: rgba(0,0,0,.4); border: 1px solid rgba(255,255,255,.25); border-radius: 8px; padding: 6px 8px; color-scheme: dark; }
  .dndspan .days { display: inline-flex; gap: 4px; }
  .dndspan button.day { min-width: 34px; padding: 6px 0; border-radius: 17px; background: rgba(0,0,0,.4); opacity: .55; }
  .dndspan button.day[aria-pressed=true] { background: rgba(255,255,255,.28); opacity: 1; }
  .dndspan button.rm { padding: 6px 10px; }
  .note { font-size: .8em; color: rgba(255,255,255,.65); margin-top: 6px; }
  .list { max-height: var(--list-height, 300px); overflow-y: auto; }
  .item { display: flex; gap: 10px; padding: 7px 0; border-bottom: 1px solid rgba(255,255,255,.1); }
  .item .when { width: 46px; flex: none; color: rgba(255,255,255,.6); font-size: .82em; font-variant-numeric: tabular-nums; }
  .item .what { flex: 1; } .item .what b { font-weight: 600; } .item .what div { font-size: .88em; color: rgba(255,255,255,.8); }
  .pill { display: inline-block; font-size: .72em; padding: 1px 8px; border-radius: 999px; background: rgba(255,255,255,.18); margin-left: 6px; }
  .pill.open { background: #d97757; } .pill.ruled { background: #5d8a5b; }
  .empty { color: rgba(255,255,255,.7); padding: 12px 0; }`;

// the catalog: each element by its name (its selector), what it is for, and its markup (catalog.html draws each)
export const CATALOG = [
  // the frame: her page's (Nina.Base.frame builds it from the card's scene, icon, title and subtitle)
  { name: "card", selector: "ha-card", part: "frame", what: "the card: her dark ground, its padding, white text" },
  { name: "scene", selector: ".bg", part: "frame", what: "the card's background: a scene's frames, darkened at the top" },
  { name: "head", selector: ".head .icon .title .sub", part: "frame", what: "the card's head: its icon (a tap opens it large), title and subtitle" },
  { name: "content", selector: ".content", part: "frame", what: "where a card's own elements go" },
  // the content: a card's own, from these only
  { name: "row", selector: ".row > label", what: "a line of a form: its label, then its controls",
    html: `<div class="row"><label>Warn at</label><input type="number" value="80"><span>°C</span></div>` },
  { name: "field", selector: "input, select", what: "a text, number, URL or secret field; a choice",
    html: `<div class="row"><label>Address</label><input placeholder="192.0.2.10"></div><div class="row"><label>Room</label><select><option>living room</option></select></div>` },
  { name: "slider", selector: 'input[type=range] + .val', what: "a value on a scale, its number beside it",
    html: `<div class="row"><label>Calm</label><input type="range" min="0" max="1" step=".1" value=".6"><span class="val">0.6</span></div>` },
  { name: "toggle", selector: "input[type=checkbox]", what: "on or off",
    html: `<div class="row"><label>Supervise</label><input type="checkbox" checked><span>watch its temperature</span></div>` },
  { name: "button", selector: "button, button.ghost", what: "an action; ghost: a second one beside it",
    html: `<div class="row"><button>Save</button><button class="ghost">Read now</button></div>` },
  { name: "note", selector: ".note", what: "a small explanation or a result under the controls",
    html: `<div class="note">Saved. She reads it every 30 seconds.</div>` },
  { name: "list", selector: ".list > .item > .when + .what", what: "a list of things with a time, scrolling past its height",
    html: `<div class="list"><div class="item"><div class="when">09:12</div><div class="what"><b>light</b><div>the kitchen light on</div></div></div><div class="item"><div class="when">09:30</div><div class="what"><b>radio</b><div>a station</div></div></div></div>` },
  { name: "pill", selector: ".pill, .pill.open, .pill.ruled", what: "a state beside a name",
    html: `<div>a surprise <span class="pill open">open</span> <span class="pill ruled">ruled</span> <span class="pill">taken</span></div>` },
  { name: "empty", selector: ".empty", what: "nothing to show yet",
    html: `<div class="empty">Nothing yet.</div>` },
];

export const sheet = new CSSStyleSheet();
sheet.replaceSync(CSS);

const sheets = new Map(); // a card's own style, by its text: one sheet for every card of that style
const own = (text) => {
  let s = sheets.get(text);
  if (!s) { s = new CSSStyleSheet(); s.replaceSync(text); sheets.set(text, s); }
  return s;
};

// adopt: her sheet first, then the root's <style> blocks as adopted sheets in their order (removed from the root)
export function adopt(root) {
  const styles = [...root.querySelectorAll("style")];
  root.adoptedStyleSheets = [sheet, ...styles.map((s) => own(s.textContent))];
  styles.forEach((s) => s.remove());
  return root;
}
