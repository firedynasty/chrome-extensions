// Copy Reader Clipboard - the toolbar icon reads the clipboard into a reader on the active tab.
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['inject.js'] });
  } catch (e) {
    console.warn('Copy Reader Clipboard: cannot inject on this page', e);
  }
});
