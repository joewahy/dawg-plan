import { sendRequest } from "../shared/messages";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type DisplayMode, type Sections, type Settings } from "../shared/settings";

const inputs = [...document.querySelectorAll<HTMLInputElement>('input[name="mode"]')];
const power = document.getElementById("enabled") as HTMLInputElement;
const powerLabel = document.getElementById("power-label")!;
const modes = document.getElementById("modes") as HTMLFieldSetElement;
const status = document.getElementById("status")!;
const checks = [...document.querySelectorAll<HTMLInputElement>('input[name="section"]')];
const sections = document.getElementById("sections") as HTMLFieldSetElement;
const dawgPath = document.getElementById("dawgpath-state")!;
const signInButton = document.getElementById("dawgpath-signin") as HTMLButtonElement;

let settings: Settings = DEFAULT_SETTINGS;

function show() {
  power.checked = settings.enabled;
  powerLabel.textContent = settings.enabled ? "On" : "Off";
  modes.disabled = !settings.enabled;
  for (const input of inputs) input.checked = input.value === settings.mode;
  sections.disabled = !settings.enabled;
  const on = Object.values(settings.sections).filter(Boolean).length;
  for (const check of checks) {
    check.checked = settings.sections[check.value as keyof Sections];
    // A card with nothing on it is what the On/Off switch is for.
    check.disabled = check.checked && on === 1;
  }
}

async function save(change: Partial<Settings>) {
  settings = { ...settings, ...change };
  show();
  await saveSettings(settings);
  status.textContent = "Saved. Open MyPlan tabs update right away.";
}

loadSettings().then((loaded) => {
  settings = loaded;
  show();
});

power.addEventListener("change", () => void save({ enabled: power.checked }));
for (const input of inputs) {
  input.addEventListener("change", () => {
    if (input.checked) void save({ mode: input.value as DisplayMode });
  });
}
for (const check of checks) {
  check.addEventListener("change", () => void save({ sections: { ...settings.sections, [check.value]: check.checked } }));
}

/** state tints the bar; leave it out while unknown. */
function showDawgPath(text: string, canSignIn: boolean, state?: "in" | "out") {
  dawgPath.textContent = text;
  const bar = dawgPath.closest<HTMLElement>(".dawgpath")!;
  if (state) bar.dataset.state = state;
  else delete bar.dataset.state;
  signInButton.hidden = !canSignIn;
}

sendRequest({ type: "dawgpath-status" }).then(
  (result) => {
    if (result.status === "ok") showDawgPath("Signed in", false, "in");
    else if (result.status === "unavailable") showDawgPath("Signed out", true, "out");
    else showDawgPath("Couldn't check", true);
  },
  () => showDawgPath("Couldn't check", true),
);

signInButton.addEventListener("click", () => {
  showDawgPath("Signing in…", false);
  // The sign-in tab usually closes this popup; the next opening checks again.
  sendRequest({ type: "dawgpath-signin", course: "CSE 142" }).then(
    (result) => (result.status === "unavailable" ? showDawgPath("Signed out", true, "out") : showDawgPath("Signed in", false, "in")),
    () => showDawgPath("Couldn't check", true),
  );
});
