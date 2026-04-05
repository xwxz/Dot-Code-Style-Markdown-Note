// Chrome Extension - Open editor in new tab when icon clicked

chrome.action.onClicked.addListener(async (tab) => {
  const editorUrl = chrome.runtime.getURL('editor.html');
  
  // Check if editor is already open
  const tabs = await chrome.tabs.query({});
  const existingTab = tabs.find(t => t.url && t.url.includes('editor.html'));
  
  if (existingTab) {
    chrome.tabs.update(existingTab.id, { active: true });
  } else {
    chrome.tabs.create({ url: editorUrl });
  }
});
