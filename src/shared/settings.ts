export type DisplayMode = "hover" | "always";

/** The parts of a course card the student can turn off. "gpa" covers the grades and the Course Outcome Index. */
export const SECTION_KEYS = ["gpa", "prereqs", "instructors", "notes"] as const;
export type Sections = Record<(typeof SECTION_KEYS)[number], boolean>;

export const ALL_SECTIONS: Sections = { gpa: true, prereqs: true, instructors: true, notes: true };

export interface Settings {
  /** False turns the extension off: no cards on MyPlan. */
  enabled: boolean;
  /** "hover": a card opens under the course you point at. "always": every course in the list shows its card. */
  mode: DisplayMode;
  sections: Sections;
}

export const DEFAULT_SETTINGS: Settings = { enabled: true, mode: "hover", sections: ALL_SECTIONS };

const KEY = "settings";

function withDefaults(value: unknown): Settings {
  const { enabled, mode, sections } = (value ?? {}) as Partial<Settings>;
  return {
    enabled: enabled !== false,
    mode: mode === "always" || mode === "hover" ? mode : DEFAULT_SETTINGS.mode,
    sections: Object.fromEntries(SECTION_KEYS.map((key) => [key, sections?.[key] !== false])) as Sections,
  };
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
