import type { AutofillReport, CandidateProfile, FillStep } from "../types";

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): boolean {
  if (!value.trim()) return false;
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

function findField(selectors: string[]): HTMLInputElement | HTMLTextAreaElement | null {
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      return el;
    }
  }
  return null;
}

function autofillAshby(profile: CandidateProfile): AutofillReport {
  const mappings: Array<{ id: string; label: string; value?: string | null; selectors: string[] }> = [
    {
      id: "name",
      label: "Full name",
      value: profile.full_name,
      selectors: ['input[name*="name" i]', 'input[autocomplete="name"]'],
    },
    {
      id: "email",
      label: "Email",
      value: profile.email,
      selectors: ['input[type="email"]', 'input[name*="email" i]'],
    },
    {
      id: "phone",
      label: "Phone",
      value: profile.phone,
      selectors: ['input[type="tel"]', 'input[name*="phone" i]'],
    },
    {
      id: "linkedin",
      label: "LinkedIn Profile",
      value: profile.linkedin,
      selectors: ['input[name*="linkedin" i]', 'input[placeholder*="linkedin" i]'],
    },
    {
      id: "github",
      label: "GitHub / Portfolio",
      value: profile.github || profile.portfolio_url,
      selectors: ['input[name*="github" i]', 'input[name*="website" i]', 'input[name*="portfolio" i]'],
    },
  ];

  const steps: FillStep[] = mappings.map((m) => {
    const el = findField(m.selectors);
    if (!m.value) {
      return { id: m.id, label: m.label, status: "skipped" };
    }
    if (!el) {
      return { id: m.id, label: m.label, status: "needs_review" };
    }
    const ok = setInputValue(el, m.value);
    return { id: m.id, label: m.label, status: ok ? "filled" : "needs_review" };
  });

  const hasFileInput = Boolean(document.querySelector('input[type="file"]'));
  steps.push({
    id: "resume",
    label: "Upload tailored PDF resume",
    status: hasFileInput ? "needs_review" : "skipped",
  });

  const filledCount = steps.filter((s) => s.status === "filled").length;
  const progress = Math.round((filledCount / steps.length) * 100);

  return { url: window.location.href, progress, steps };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "AUTOFILL_ASHBY" && message.profile) {
    sendResponse(autofillAshby(message.profile as CandidateProfile));
  }
});