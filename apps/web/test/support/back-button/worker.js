// The worker the browser test speaks to over DevTools (support/browser.ts): the browser's own back and forward
// (chrome.tabs.goBack and goForward, what its buttons do) for the tab DevTools knows as `targetId`.
globalThis.travel = async (targetId, way) => {
  const tab = (await chrome.debugger.getTargets()).find((each) => each.id === targetId);
  if (tab?.tabId === undefined) throw new Error("the extension does not see the tab");
  await (way === "back" ? chrome.tabs.goBack(tab.tabId) : chrome.tabs.goForward(tab.tabId));
};
