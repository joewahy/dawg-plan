import { DEFAULT_SETTINGS, loadSettings, onSettingsChange, type Settings } from "../shared/settings";
import { SIGNED_IN_KEY } from "../shared/messages";
import { startAlways, type AlwaysMode } from "./always";
import { showSections } from "./card";
import { onCoursePage, startCoursePage } from "./coursepage";
import { startHover } from "./hover";

let always: AlwaysMode | null = null;
let stopHover: (() => void) | null = null;
let stopCoursePage: (() => void) | null = null;
let current = DEFAULT_SETTINGS;

// Hover runs in both modes and skips rows that already have an Always card.
// Course pages get no hover cards: their card stays open under the overview.
function apply(settings: Settings) {
  const { enabled, mode, sections } = settings;
  // The course page card stays open across setting changes, unless its sections changed.
  if (JSON.stringify(sections) !== JSON.stringify(current.sections)) {
    stopCoursePage?.();
    stopCoursePage = null;
  }
  current = settings;
  showSections(sections);
  always?.stop();
  always = enabled && mode === "always" ? startAlways() : null;
  stopHover?.();
  stopHover = null;
  if (!enabled) {
    stopCoursePage?.();
    stopCoursePage = null;
    return;
  }
  stopCoursePage ??= startCoursePage();
  stopHover = startHover((row) => (always?.has(row) ?? false) || onCoursePage());
}

loadSettings().then(apply, () => apply(DEFAULT_SETTINGS));
onSettingsChange(apply);

// Signed in to DawgPath from the popup: reload the open cards that were waiting.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes[SIGNED_IN_KEY]) return;
  stopCoursePage?.();
  stopCoursePage = null;
  apply(current);
});
