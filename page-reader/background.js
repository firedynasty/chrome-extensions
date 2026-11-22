// Page Reader — service worker
// Injects the reader into the active tab via toolbar icon, shortcut, or context menu.
// distinguish.txt (URL pattern -> helper) is read on each run and handed to inject.js.

async function scrape(tab, startText = '') {
  if (!tab || !tab.id) return;
  try {
    const rules = await (await fetch(chrome.runtime.getURL('distinguish.txt'))).text();
    const stored = await chrome.storage.local.get(['pageReaderFontSize']);
    const savedFontSize = stored && stored.pageReaderFontSize ? Number(stored.pageReaderFontSize) : 15;

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (rulesText, selected, fontSize) => {
        window.__scrRules = rulesText;
        window.__pageReaderStartText = selected || '';
        window.__pageReaderFontSize = fontSize || 15;
      },
      args: [rules, startText, savedFontSize],
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['inject.js'],
    });
  } catch (e) {
    console.warn('Page Reader: cannot inject on this page', e);
  }
}

function setupContextMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'page-reader-from-here',
      title: 'Read page from here in Page Reader',
      contexts: ['selection', 'page'],
    });
  });
}

chrome.runtime.onInstalled.addListener(setupContextMenu);
chrome.runtime.onStartup.addListener(setupContextMenu);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'page-reader-from-here' && tab) {
    const selectedText = (info.selectionText || '').trim();
    await scrape(tab, selectedText);
  }
});

chrome.action.onClicked.addListener((tab) => scrape(tab, ''));

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'scrape-page') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  scrape(tab, '');
});
