import { useEffect, useState } from "react";
import type { AutofillReport, CandidateProfile } from "../types";

const API_BASE = "http://127.0.0.1:8007";

export function App() {
  const [token, setToken] = useState("");
  const [applicationId, setApplicationId] = useState("");
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [report, setReport] = useState<AutofillReport | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    chrome.storage.local.get(["cueapply_token", "cueapply_profile"], (data) => {
      if (data.cueapply_token) setToken(data.cueapply_token);
      if (data.cueapply_profile) setProfile(data.cueapply_profile);
    });
  }, []);

  async function connectAccount() {
    setStatus(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token.trim()}` },
      });
      if (!res.ok) throw new Error(`Auth failed (${res.status})`);
      const me = (await res.json()) as { candidate_id: string };
      const pRes = await fetch(`${API_BASE}/api/candidates/${me.candidate_id}`, {
        headers: { Authorization: `Bearer ${token.trim()}` },
      });
      if (!pRes.ok) throw new Error(`Profile load failed (${pRes.status})`);
      const loaded = (await pRes.json()) as CandidateProfile;
      await chrome.storage.local.set({
        cueapply_token: token.trim(),
        cueapply_profile: loaded,
      });
      setProfile(loaded);
      setStatus(`Connected as ${loaded.full_name}`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Could not connect");
    }
  }

  async function runAutofill() {
    if (!profile) return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    chrome.tabs.sendMessage(tab.id, { type: "AUTOFILL_ASHBY", profile }, (res: AutofillReport) => {
      if (chrome.runtime.lastError) {
        setStatus("Open an Ashby job application tab first.");
        return;
      }
      setReport(res);
    });
  }

  function downloadPdf() {
    if (!applicationId.trim()) return;
    chrome.runtime.sendMessage(
      {
        type: "DOWNLOAD_PDF",
        url: `${API_BASE}/api/applications/${applicationId.trim()}/pdf`,
        filename: `cueapply-${applicationId.trim()}.pdf`,
      },
      (res) => {
        setStatus(res?.ok ? "PDF download started." : `PDF error: ${res?.error ?? "unknown"}`);
      },
    );
  }

  return (
    <div className="stack">
      <div className="card stack">
        <h1 className="title">CueApply</h1>
        <p className="muted">Paste your JWT from the CueApply web app to sync your profile.</p>
        <input
          className="input"
          type="password"
          placeholder="Bearer JWT token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        <button className="btn" type="button" onClick={connectAccount}>
          Connect profile
        </button>
        {profile && <p className="muted">Loaded: {profile.full_name}</p>}
      </div>

      <div className="card stack">
        <button className="btn" type="button" disabled={!profile} onClick={runAutofill}>
          Autofill this page
        </button>
        <input
          className="input"
          placeholder="Application ID (for tailored PDF)"
          value={applicationId}
          onChange={(e) => setApplicationId(e.target.value)}
        />
        <button className="btn btn-secondary" type="button" onClick={downloadPdf}>
          Download tailored PDF
        </button>
        {status && <p className="muted">{status}</p>}
      </div>

      {report && (
        <div className="card">
          <strong>Autofilling · {report.progress}%</strong>
          <div className="bar">
            <i style={{ width: `${report.progress}%` }} />
          </div>
          {report.steps.map((step) => (
            <div className="step" key={step.id}>
              <span>{step.label}</span>
              <span className={`pill ${step.status === "filled" ? "" : "pill-warn"}`}>
                {step.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}