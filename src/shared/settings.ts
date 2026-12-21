export type DisplayMode = "hover" | "always";

export interface Settings {
  /** "hover": a card opens under the course you point at. "always": every course in the list shows its card. */
  mode: DisplayMode;
}

export const DEFAULT_SETTINGS: Settings = { mode: "hover" };

const KEY = "settings";

function withDefaults(value: unknown): Settings {
  const mode = (value as Partial<Settings> | undefined)?.mode;
  return { mode: mode === "always" || mode === "hover" ? mode : DEFAULT_SETTINGS.mode };
}

export async function loadSettings(): Promise<Settings> {
  return withDefaults((await chrome.storage.sync.get(KEY))[KEY]);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.sync.set({ [KEY]: settings });
}

export function onSettingsChange(listener: (settings: Settings) => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes[KEY]) listener(withDefaults(changes[KEY].newValue));
  });
}
