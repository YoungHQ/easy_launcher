export type NavMove = "up" | "down" | "pageUp" | "pageDown" | "home" | "end";

const NAV_PAGE_STEP = 4;

// Compute the next selected row index for keyboard navigation. Handles the
// "move" verbs uniformly across the launcher's result surfaces:
//   "up"/"down" wrap around (down from the last row goes to the first),
//   "pageUp"/"pageDown" jump a fixed page, "home"/"end" snap to the edges.
export function stepSelectionIndex(current: number, count: number, move: NavMove): number {
  if (count <= 0) {
    return 0;
  }
  const last = count - 1;
  const clamped = Math.min(Math.max(current, 0), last);
  switch (move) {
    case "up":
      return clamped <= 0 ? last : clamped - 1;
    case "down":
      return clamped >= last ? 0 : clamped + 1;
    case "pageUp":
      return Math.max(0, clamped - NAV_PAGE_STEP);
    case "pageDown":
      return Math.min(last, clamped + NAV_PAGE_STEP);
    case "home":
      return 0;
    case "end":
      return last;
    default:
      return clamped;
  }
}

export function navMoveFromKey(key: string): NavMove | null {
  switch (key) {
    case "ArrowDown":
      return "down";
    case "ArrowUp":
      return "up";
    case "PageDown":
      return "pageDown";
    case "PageUp":
      return "pageUp";
    case "Home":
      return "home";
    case "End":
      return "end";
    default:
      return null;
  }
}

export function isSortModeToggleKey(key: string): boolean {
  return key === " " || key === "Space" || key === "Spacebar";
}

// Grow a chat composer textarea to fit its content, up to a cap (after which it
// scrolls). Keeps short drafts compact and long ones readable without a fixed,
// cramped height.
const AI_COMPOSER_MAX_HEIGHT = 168;
export function autoGrowTextarea(element: HTMLTextAreaElement) {
  element.style.height = "auto";
  element.style.height = `${Math.min(element.scrollHeight, AI_COMPOSER_MAX_HEIGHT)}px`;
}
