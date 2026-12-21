import { loadSettings, onSettingsChange, type DisplayMode } from "../shared/settings";
import { startAlways, type AlwaysMode } from "./always";
import { startHover } from "./hover";

let always: AlwaysMode | null = null;
let stopHover: (() => void) | null = null;

// Hover stays on in both modes: in Always mode it still serves the section
// rows on course pages, and skips rows that already have an Always card.
function apply(mode: DisplayMode) {
  always?.stop();
  always = mode === "always" ? startAlways() : null;
  stopHover?.();
  stopHover = startHover((row) => always?.has(row) ?? false);
}

loadSettings().then(
  (settings) => apply(settings.mode),
  () => apply("hover"),
);
onSettingsChange((settings) => apply(settings.mode));
