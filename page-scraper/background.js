// Page Scraper — service worker
// Toolbar icon or the keyboard command injects the scraper into the active tab.
// distinguish.txt (URL pattern -> helper) is read on each run and handed to inject.js.

async function scrape(tab) {
  if (!tab || !tab.id) return;
  try {
    const rules = await (await fetch(chrome.runtime.getURL('distinguish.txt'))).text();
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (text) => { window.__scrRules = text; },
      args: [rules],
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['inject.js'],
    });
  } catch (e) {
    console.warn('Page Scraper: cannot inject on this page', e);
  }
}

chrome.action.onClicked.addListener(scrape);

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'scrape-page') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  scrape(tab);
});
