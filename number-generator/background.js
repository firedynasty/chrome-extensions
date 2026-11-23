// Random Number Generator - service worker
// Toolbar icon toggles the injected random number generator modal on the active tab.

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['inject.js'],
    });
  } catch (e) {
    console.warn('Random Number Generator: cannot inject on this page', e);
  }
});
