const API = "http://127.0.0.1:8007";

async function api(path: string, init: RequestInit = {}) {
  const { token } = await chrome.storage.local.get("token");
  if (!token) throw new Error("Sign in at localhost:5173 first.");
  const res = await fetch(API + path, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Request failed (${res.status}). ${await res.text()}`);
  return res;
}

const clean = (url: string) => url.split("#")[0].replace(/\/+$/, "").toLowerCase();

async function load(pageUrl: string) {
  const { candidateId } = await chrome.storage.local.get("candidateId");
  const profile = await (await api(`/api/candidates/${candidateId}`)).json();
  const { applications } = await (await api(`/api/candidates/${candidateId}/applications`)).json();
  const page = clean(pageUrl);
  // The query is kept because many sites put the job number there
  let app = applications.find((a: any) => {
    const job = clean(a.job.url);
    return job.length > 12 && (page === job || page.startsWith(job + "/") || page.startsWith(job + "?"));
  });
  // Carry the job over from the listing to the employer's site for 30 minutes
  let carried = false;
  if (app) {
    await chrome.storage.local.set({ last: { id: app.application_id, at: Date.now() } });
  } else {
    const { last } = await chrome.storage.local.get("last");
    if (last && Date.now() - last.at < 30 * 60 * 1000) {
      app = applications.find((a: any) => a.application_id === last.id);
      carried = Boolean(app);
    }
  }
  return { profile, app: app ?? null, carried };
}

async function pdf(applicationId: string) {
  const res = await api(`/api/applications/${applicationId}/pdf`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

async function handle(msg: any) {
  if (msg.type === "LOAD") return load(msg.url);
  if (msg.type === "PDF") return pdf(msg.id);
  if (msg.type === "DOWNLOAD") {
    const url = `data:application/pdf;base64,${await pdf(msg.id)}`;
    return chrome.downloads.download({ url, filename: "CueApply_resume.pdf" });
  }
  if (msg.type === "GENERATE") {
    const body = JSON.stringify({ url: msg.url, text: msg.text });
    return (await api("/api/runs/from-link", { method: "POST", body })).json();
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  handle(msg).then(
    (data) => reply({ data }),
    (err) => reply({ error: String(err.message ?? err) }),
  );
  return true;
});

// Clicking the icon adds the panel to whatever page you are on, once
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  const target = { tabId: tab.id };
  const [check] = await chrome.scripting.executeScript({
    target,
    func: () => {
      const w = window as any;
      const open = Boolean(w.__cueapply);
      w.__cueapply = true;
      return open;
    },
  });
  if (!check.result) await chrome.scripting.executeScript({ target, files: ["panel.js"] });
});
export {};
