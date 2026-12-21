import { loadSettings, saveSettings, type DisplayMode } from "../shared/settings";

const inputs = [...document.querySelectorAll<HTMLInputElement>('input[name="mode"]')];
const status = document.getElementById("status")!;

loadSettings().then((settings) => {
  for (const input of inputs) input.checked = input.value === settings.mode;
});

for (const input of inputs) {
  input.addEventListener("change", async () => {
    if (!input.checked) return;
    await saveSettings({ mode: input.value as DisplayMode });
    status.textContent = "Saved. Open MyPlan tabs update right away.";
  });
}
