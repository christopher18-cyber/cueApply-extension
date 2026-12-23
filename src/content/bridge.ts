// Runs on the CueApply web app and shares your sign-in with the extension.
let last: string | null | undefined;

function sync() {
  const token = localStorage.getItem("cueapply_token");
  if (token === last) return;
  last = token;
  const user = JSON.parse(localStorage.getItem("cueapply_user") ?? "null");
  chrome.storage.local.set({ token, candidateId: user?.candidate_id ?? null });
}

sync();
setInterval(sync, 2000);
export {};