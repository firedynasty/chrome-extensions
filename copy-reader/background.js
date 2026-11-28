// Copy Reader - the toolbar icon starts the reader in the active tab.
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['inject.js'] });
  } catch (e) {
    console.warn('Copy Reader: cannot inject on this page', e);
  }
});
