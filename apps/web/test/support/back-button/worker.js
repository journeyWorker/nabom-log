// The worker the browser test speaks to over DevTools (support/browser.ts): the browser's own back and forward
// (chrome.tabs.goBack and goForward, what its buttons do) for the tab DevTools knows as `targetId`. `back-twice` is two
// backs asked together, as a back key repeated or a back gesture that lands twice: the second does not wait for the
// page to answer the first.
globalThis.travel = async (targetId, way) => {
  const tab = (await chrome.debugger.getTargets()).find((each) => each.id === targetId);
  if (tab?.tabId === undefined) throw new Error("the extension does not see the tab");
  if (way === "back-twice") {
    await Promise.all([chrome.tabs.goBack(tab.tabId), chrome.tabs.goBack(tab.tabId)]);
    return;
  }
  await (way === "back" ? chrome.tabs.goBack(tab.tabId) : chrome.tabs.goForward(tab.tabId));
};
