// "back": the tab that asked is closed and Nina's own comes forward; the only tab goes back to her screen instead.
const HERS = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//;
browser.runtime.onMessage.addListener(async (msg, sender) => {
  if (msg !== "back" || !sender.tab) return;
  const tabs = await browser.tabs.query({});
  const hers = tabs.find((t) => t.id !== sender.tab.id && HERS.test(t.url || ""));
  if (hers) {
    await browser.tabs.update(hers.id, { active: true });
    await browser.tabs.remove(sender.tab.id);
  } else {
    const first = tabs.find((t) => t.id !== sender.tab.id);
    if (first) await browser.tabs.remove(sender.tab.id);
    else await browser.tabs.update(sender.tab.id, { url: "http://localhost:8770/nina/shell.html" });
  }
});
