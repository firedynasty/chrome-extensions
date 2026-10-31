// YT Controls - service worker
// Toolbar icon toggles the control bar on the active YouTube watch tab (no popup).

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id || !/^https:\/\/www\.youtube\.com\/watch/.test(tab.url || '')) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { action: 'toggle' });
  } catch (e) {
    // Not injected yet: injecting activates the bar on this video.
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    } catch (err) {
      console.warn('YT Controls: cannot inject here', err);
    }
  }
});
