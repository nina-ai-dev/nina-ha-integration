// Nina's kiosk has no tab bar and no back button (userChrome.css hides the browser's own): a page her setup opens
// (Google's sign-in, AI Studio) had no way back (the maintainer, 2026-12-07). A small button over every page that is
// not hers; the background script closes the tab, or goes back to her screen when it is the only one.
(() => {
  if (window.top !== window || document.getElementById("nina-kiosk-back")) return;
  const host = document.createElement("div");
  host.id = "nina-kiosk-back";
  host.style.cssText = "all: initial; position: fixed; top: 6px; left: 50%; transform: translateX(-50%); z-index: 2147483647;";
  const root = host.attachShadow({ mode: "closed" });
  const b = document.createElement("button");
  b.textContent = "‹ Back to Nina";
  b.style.cssText = "all: initial; font: 500 16px/1 system-ui, sans-serif; color: #fff; background: #d97757; padding: 10px 18px;"
    + " border-radius: 999px; box-shadow: 0 2px 10px rgba(0,0,0,.45); cursor: pointer; opacity: .92;";
  b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); browser.runtime.sendMessage("back"); }, true);
  root.appendChild(b);
  const put = () => { if (!host.isConnected) (document.body || document.documentElement).appendChild(host); };
  put();
  new MutationObserver(put).observe(document.documentElement, { childList: true, subtree: false }); // a page that rebuilds its body
  setInterval(put, 2000);
})();
