// Dropbox Loop Controls - service worker
// Toolbar icon toggles the control bar on the active Dropbox tab (no popup).

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id || !/^https:\/\/www\.dropbox\.com\//.test(tab.url || '')) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { action: 'toggle' });
  } catch (e) {
    // Not injected yet: injecting shows the bar.
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    } catch (err) {
      console.warn('Dropbox Loop Controls: cannot inject here', err);
    }
  }
});
