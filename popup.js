document.getElementById('openEditor').addEventListener('click', async () => {
  const editorUrl = chrome.runtime.getURL('editor.html');
  
  const tabs = await chrome.tabs.query({});
  const existingTab = tabs.find(t => t.url && t.url.includes('editor.html'));
  
  if (existingTab) {
    chrome.tabs.update(existingTab.id, { active: true });
  } else {
    chrome.tabs.create({ url: editorUrl });
  }
  
  window.close();
});
