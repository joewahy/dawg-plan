import { loadSettings, onSettingsChange, type DisplayMode } from "../shared/settings";
import { startAlways, type AlwaysMode } from "./always";
import { onCoursePage, startCoursePage } from "./coursepage";
import { startHover } from "./hover";

let always: AlwaysMode | null = null;
let stopHover: (() => void) | null = null;

// Hover runs in both modes and skips rows that already have an Always card.
// Course pages get no hover cards: their card stays open under the overview.
function apply(mode: DisplayMode) {
  always?.stop();
  always = mode === "always" ? startAlways() : null;
  stopHover?.();
  stopHover = startHover((row) => (always?.has(row) ?? false) || onCoursePage());
}

startCoursePage();

loadSettings().then(
  (settings) => apply(settings.mode),
  () => apply("hover"),
);
onSettingsChange((settings) => apply(settings.mode));
