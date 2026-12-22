chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => {});
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "DOWNLOAD_PDF" && typeof message.url === "string") {
    chrome.storage.local.get(["cueapply_token"], async (data) => {
      try {
        const headers: HeadersInit = {};
        if (data.cueapply_token) {
          headers.Authorization = `Bearer ${data.cueapply_token}`;
        }
        const res = await fetch(message.url, { headers });
        if (!res.ok) {
          sendResponse({ ok: false, error: `HTTP ${res.status}` });
          return;
        }
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        chrome.downloads.download(
          {
            url: objectUrl,
            filename: message.filename || "cueapply-resume.pdf",
            saveAs: true,
          },
          () => {
            setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
            sendResponse({ ok: true });
          },
        );
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    });
    return true;
  }
});