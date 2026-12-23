// The panel beside a job page. It never clicks Next or Submit.
let profile: any = null;
let app: any = null;
let answers: Record<string, string> = {};
let lastStep = "";
let filling = false;
let carried = false;

// Left for you every time, and never saved
const PRIVATE = /password|social security|passport|national id|date of birth|gender|race|ethnic|disab|veteran|bank|card number/;
const TEXT = 'input:not([type]),input[type="text"],input[type="email"],input[type="tel"],input[type="url"],textarea';
type Box = HTMLInputElement | HTMLTextAreaElement;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tidy = (s?: string | null) => (s ?? "").toLowerCase().replace(/\*|required/g, "").replace(/\s+/g, " ").trim();
const all = <T extends Element>(css: string) => Array.from(document.querySelectorAll<T>(css));

async function send(msg: object): Promise<any> {
  const res = await chrome.runtime.sendMessage(msg);
  if (res.error) throw new Error(res.error);
  return res.data;
}

const host = document.createElement("div");
const root = host.attachShadow({ mode: "open" });
root.innerHTML = `<style>
  .panel{position:fixed;top:16px;right:16px;width:300px;max-height:85vh;overflow:auto;z-index:2147483647;
    background:#fff;color:#101418;border:1px solid #d3d9df;border-radius:18px;padding:14px;
    font:14px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px #0003}
  header{display:flex;justify-content:space-between;font-weight:700}
  button{width:100%;margin-top:8px;padding:10px;border-radius:999px;border:1px solid #d3d9df;
    background:#fff;color:#101418;font-weight:600;cursor:pointer}
  .main{background:#14d99a;border-color:#14d99a} header button{width:auto;margin:0;padding:2px 10px}
  [hidden]{display:none}
</style>
<div class="panel">
  <header>CueApply <button id="hide">Hide</button></header>
  <div id="body">
    <p id="job"></p><p id="keywords"></p>
    <button class="main" id="fill">Autofill</button>
    <button id="save">Remember my answers on this page</button>
    <button id="attach">Attach this resume</button>
    <button id="download">Download resume</button>
    <button id="generate">Generate custom resume</button>
    <button id="refresh">Refresh</button>
    <p id="status" role="status"></p>
  </div>
</div>`;
document.documentElement.append(host);

const el = (id: string) => root.getElementById(id) as HTMLElement;
const say = (text: string) => (el("status").textContent = text);

async function refresh() {
  ({ profile, app, carried } = await send({ type: "LOAD", url: location.href }));
  answers = (await chrome.storage.local.get("answers")).answers ?? {};
  el("job").textContent = app
    ? `${carried ? "From your last job. Check it matches: " : ""}${app.job.title} at ${app.job.company} (${app.status})`
    : "No resume for this page yet. Generate one from the job post page.";
  el("keywords").textContent = app?.keyword_coverage != null
    ? `Keyword coverage: ${app.keyword_coverage}%. Missing: ${app.missing_keywords.join(", ") || "none"}`
    : "";
  el("attach").hidden = el("download").hidden = !app?.pdf_path;
  el("generate").hidden = !!app && !carried;
}

// The question a field is asking
function question(node: Element): string {
  const own = (node as HTMLInputElement).labels?.[0]?.textContent;
  const box = node.closest('fieldset,[data-automation-id^="formField"]');
  return tidy(box?.querySelector("legend,label")?.textContent || own || node.getAttribute("aria-label"));
}

function describe(node: Element) {
  const attrs = ["name", "id", "autocomplete", "data-automation-id", "placeholder", "aria-label"]
    .map((a) => node.getAttribute(a));
  return tidy([question(node), ...attrs].filter(Boolean).join(" "));
}

function type(input: Box, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")?.set;
  setter?.call(input, value);
  for (const name of ["input", "change", "blur"]) input.dispatchEvent(new Event(name, { bubbles: true }));
}

function profileValue(key: string): string | undefined {
  if (/company|employer|school|preferred|middle|extension|code|user.?name/.test(key)) return;
  const names = profile.full_name.trim().split(/\s+/);
  const rules: [RegExp, string][] = [
    [/first.?name|given.?name/, names[0]],
    [/last.?name|family.?name|surname/, names.slice(1).join(" ")],
    [/full.?name|your name|_systemfield_name|(^| )name\b/, profile.full_name],
    [/e-?mail/, profile.email],
    [/phone|mobile|\btel\b/, profile.phone],
    [/linkedin/, profile.linkedin],
    [/github/, profile.github],
    [/portfolio|website/, profile.portfolio_url],
  ];
  return rules.find(([pattern]) => pattern.test(key))?.[1];
}

const radioText = (r: HTMLInputElement) => tidy(r.labels?.[0]?.textContent);
const dropdowns = () => all<HTMLButtonElement>('button[aria-haspopup="listbox"]');

async function fill() {
  filling = true;
  let count = 0;
  for (const input of all<Box>(TEXT)) {
    const key = describe(input);
    if (input.value || PRIVATE.test(key)) continue;
    const value = answers[question(input)] || profileValue(key);
    if (value) { type(input, value); count++; }
  }
  for (const select of all<HTMLSelectElement>("select")) {
    const saved = answers[question(select)];
    const option = Array.from(select.options).find((o) => tidy(o.text) === saved);
    if (saved && option && !select.value) {
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      count++;
    }
  }
  for (const radio of all<HTMLInputElement>('input[type="radio"]')) {
    if (answers[question(radio)] === radioText(radio) && !radio.checked) { radio.click(); count++; }
  }
  // Workday draws its own dropdowns: open, pick, or close again
  for (const button of dropdowns()) {
    const saved = answers[question(button)];
    if (!saved || !/select one/i.test(button.textContent ?? "")) continue;
    button.click();
    await wait(500);
    const option = all<HTMLElement>('[role="option"]').find((o) => tidy(o.textContent) === saved);
    if (option) { option.click(); count++; } else button.click();
    await wait(300);
  }
  filling = false;
  say(`Filled ${count} fields. Check them, then continue yourself.`);
}

async function remember() {
  const found: [string, string][] = [
    ...all<Box>(TEXT).map((i): [string, string] => [question(i), i.value.trim()]),
    ...all<HTMLSelectElement>("select").filter((s) => s.value)
      .map((s): [string, string] => [question(s), tidy(s.selectedOptions[0]?.text)]),
    ...all<HTMLInputElement>('input[type="radio"]:checked')
      .map((r): [string, string] => [question(r), radioText(r)]),
    ...dropdowns().filter((b) => !/select one/i.test(b.textContent ?? ""))
      .map((b): [string, string] => [question(b), tidy(b.textContent)]),
  ];
  const keep = found.filter(([q, a]) => q && a && !PRIVATE.test(q));
  answers = { ...answers, ...Object.fromEntries(keep) };
  await chrome.storage.local.set({ answers });
  say(`Saved ${keep.length} answers for next time.`);
}

// After your first Autofill, fill each new step as it appears
function watchSteps() {
  const step = () => all(`${TEXT},select,button[aria-haspopup="listbox"]`).map(question).join("|");
  lastStep = step();
  let timer = 0;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (filling || step() === lastStep) return;
      lastStep = step();
      fill();
    }, 1500);
  }).observe(document.body, { childList: true, subtree: true });
}

async function attach() {
  const inputs = all<HTMLInputElement>('input[type="file"]');
  const input = inputs.find((i) => /resume|cv/i.test(describe(i) + i.parentElement?.textContent))
    ?? (inputs.length === 1 ? inputs[0] : undefined);
  if (!input) return say("No resume upload box found. Download it and upload it yourself.");
  const data = atob(await send({ type: "PDF", id: app.application_id }));
  const files = new DataTransfer();
  files.items.add(new File([Uint8Array.from(data, (c) => c.charCodeAt(0))], "Resume.pdf", { type: "application/pdf" }));
  input.files = files.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  say("Resume attached. Check that the page shows it.");
}

async function generate() {
  // Highlight the job description first on pages that list many jobs
  const selected = window.getSelection()?.toString() ?? "";
  const text = (selected.length > 200 ? selected : document.body.innerText).slice(0, 15000);
  await send({ type: "GENERATE", url: location.href, text });
  say("Writing your resume...");
  app = null;
  for (let i = 0; i < 60 && (!app?.pdf_path || carried); i++) {
    await wait(5000);
    await refresh();
  }
  say(app?.pdf_path ? "Resume ready. Review it in the web app." : "Not ready. Check the agent terminal.");
}

function on(id: string, action: () => unknown) {
  el(id).onclick = async () => {
    try {
      await action();
    } catch (err) {
      filling = false;
      say((err as Error).message);
    }
  };
}
let watching = false;
on("fill", async () => {
  if (!profile) return say("Sign in, then press Refresh.");
  await fill();
  if (app?.pdf_path && document.querySelector('input[type="file"]')) await attach();
  if (!watching) { watching = true; watchSteps(); }
});
on("save", remember);
on("attach", attach);
on("download", () => send({ type: "DOWNLOAD", id: app.application_id }));
on("generate", generate);
on("refresh", refresh);
on("hide", () => (el("body").hidden = !el("body").hidden));
el("attach").hidden = el("download").hidden = true;
refresh().catch((err) => say(err.message));
export {};
