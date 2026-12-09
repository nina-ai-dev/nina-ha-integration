// One event stream for the whole screen. A browser opens at most six connections to a panel (HTTP/1.1), and a stream
// keeps one for good. Each screen had three (her face's card, shell.html, side.html in its frame), and a page that was
// loaded again had the old page's beside its own: six, and every request waited (2026-12-01).
//
// Her own pages load this before their modules (a plain script). It puts the stream where the cards look for it
// (window.__ninaStreams[her panel]: each card makes one only when there is none), so they all share it. The outermost
// of her pages opens it; a page of hers in a frame joins that one. It is closed when the page is left, and opened
// again when the browser brings the page back. Whoever listens late is told what stands (up, the last status): the
// panel says the status once, when the stream opens. In Home Assistant nothing loads this: the cards are as before.
(() => {
  const panel = location.origin, streams = (window.__ninaStreams ||= {});
  if (streams[panel]) return;
  const now = { up: false, status: null }; // what stands (the outermost page's; a framed one reads that)
  let screen = null; // the outermost page's, for a page of hers in its frame
  try { if (window.parent !== window && window.parent.location.origin === panel) screen = window.parent.__ninaScreen || null; } catch { /* another origin's frame */ }

  const t = new EventTarget(), state = screen ? screen.now : now;
  const say = (kind, data) => t.dispatchEvent(data === undefined ? new Event(kind) : new MessageEvent(kind, { data }));
  const add = t.addEventListener.bind(t);
  t.addEventListener = (kind, f, o) => {
    add(kind, f, o);
    const e = kind === "up" && state.up ? new Event("up")
      : kind === "status" && state.up && state.status !== null ? new MessageEvent("status", { data: state.status }) : null;
    if (e && f) queueMicrotask(() => (typeof f === "function" ? f.call(t, e) : f.handleEvent(e)));
  };
  streams[panel] = t;

  if (screen) {
    let leave = screen.join(say);
    addEventListener("pagehide", () => { leave?.(); leave = null; });
    addEventListener("pageshow", (e) => { if (e.persisted && !leave) leave = screen.join(say); });
    window.__ninaScreen = screen; // a page in a frame of this one joins the same
    return;
  }

  const members = new Set([say]);
  const tell = (kind, data) => {
    for (const f of [...members]) {
      try { f(kind, data); } catch { members.delete(f); } // a frame that is gone (a listener's own error is not thrown here)
    }
  };
  let es = null, again = 0;
  const open = () => {
    clearTimeout(again);
    if (es) return;
    const s = es = new EventSource(`${panel}/api/events`);
    const mine = (f) => (m) => { if (es === s) f(m); }; // nothing of a stream already closed
    s.addEventListener("ev", mine((m) => tell("ev", m.data)));
    s.addEventListener("status", mine((m) => { now.status = m.data; tell("status", m.data); }));
    s.onopen = mine(() => { now.up = true; tell("up"); });
    s.onerror = mine(() => { close(); tell("down"); again = setTimeout(open, 5000); });
  };
  const close = () => { clearTimeout(again); es?.close(); es = null; now.up = false; };
  window.__ninaScreen = { now, join: (f) => { members.add(f); return () => members.delete(f); } };
  addEventListener("pagehide", close);
  addEventListener("pageshow", (e) => { if (e.persisted) open(); });
  open();
})();
