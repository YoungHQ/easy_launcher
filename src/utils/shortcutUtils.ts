import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  DEFAULT_AI_SHORTCUT,
  DEFAULT_LAUNCHER_SHORTCUT,
} from "../constants/appConstants";
import type { ShortcutRecorderTarget } from "../types/common";

export function shortcutLabelFromKeyboardEvent(
  event: KeyboardEvent | ReactKeyboardEvent<HTMLInputElement>,
): { value: string | null; error?: string } {
  const key = shortcutKeyFromEvent(event);
  if (!key) {
    return { value: null, error: "继续按下主键" };
  }

  const modifiers = [
    event.ctrlKey ? "Ctrl" : null,
    event.altKey ? "Alt" : null,
    event.shiftKey ? "Shift" : null,
    event.metaKey ? "Super" : null,
  ].filter((part): part is string => Boolean(part));
  const value = [...modifiers, key].join("+");
  const error = shortcutValidationMessage(value);
  return error ? { value: null, error } : { value };
}

export function shortcutKeyFromEvent(
  event: KeyboardEvent | ReactKeyboardEvent<HTMLInputElement>,
): string | null {
  if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) {
    return null;
  }

  const lowerKey = event.key.toLowerCase();
  if (event.key === " " || lowerKey === "spacebar") {
    return "Space";
  }
  if (lowerKey === "printscreen") {
    return "PrintScreen";
  }
  if (lowerKey === "scrolllock") {
    return "ScrollLock";
  }
  if (lowerKey === "pause") {
    return "Pause";
  }
  if (lowerKey === "insert") {
    return "Insert";
  }
  if (/^f\d{1,2}$/i.test(event.key)) {
    return event.key.toUpperCase();
  }
  if (event.key.length === 1) {
    return event.key.toUpperCase();
  }

  return `${event.key.charAt(0).toUpperCase()}${event.key.slice(1)}`;
}

export function shortcutValidationMessage(value: string): string | null {
  if (!value.trim()) {
    return "快捷键不能为空";
  }

  return normalizeShortcutLabelForUi(value) ? null : "格式无效或缺少修饰键";
}

export function normalizeShortcutLabelForUi(value: string): string | null {
  return (
    normalizeShortcutPartsForUi(shortcutLabelPartsForUi(value, false)) ??
    (value.includes("-") ? normalizeShortcutPartsForUi(shortcutLabelPartsForUi(value, true)) : null)
  );
}

export function shortcutMigrationSuggestion(value: string): string | null {
  const trimmed = value.trim();
  const normalized = normalizeShortcutLabelForUi(trimmed);
  if (!normalized || normalized === trimmed) {
    return null;
  }

  return normalized;
}

export function shortcutLabelPartsForUi(value: string, splitHyphen: boolean): string[] {
  return value
    .trim()
    .split(splitHyphen ? /[+＋,，、\s-]+/ : /[+＋,，、\s]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function normalizeShortcutPartsForUi(parts: string[]): string | null {
  if (parts.length === 0) {
    return null;
  }

  let hasModifier = false;
  const normalizedParts = parts.map((part) => {
    const lowerPart = part.toLowerCase();
    switch (lowerPart) {
      case "ctrl":
      case "control":
        hasModifier = true;
        return "Ctrl";
      case "alt":
      case "option":
        hasModifier = true;
        return "Alt";
      case "shift":
        hasModifier = true;
        return "Shift";
      case "super":
      case "win":
      case "cmd":
      case "command":
        hasModifier = true;
        return "Super";
      case "space":
        return "Space";
      case "printscreen":
      case "print_screen":
      case "print-screen":
        return "PrintScreen";
      case "scrolllock":
      case "scroll_lock":
      case "scroll-lock":
        return "ScrollLock";
      default:
        if (lowerPart.length === 1) {
          return lowerPart.toUpperCase();
        }
        if (/^f\d{1,2}$/.test(lowerPart)) {
          return lowerPart.toUpperCase();
        }
        return `${lowerPart.charAt(0).toUpperCase()}${lowerPart.slice(1)}`;
    }
  });

  const modifierOrder = ["Ctrl", "Alt", "Shift", "Super"];
  const keyParts = normalizedParts.filter((part) => !modifierOrder.includes(part));
  if (keyParts.length !== 1) {
    return null;
  }

  if (!hasModifier && !isAllowedSingleShortcutKey(keyParts)) {
    return null;
  }

  return [
    ...modifierOrder.filter((modifier) => normalizedParts.includes(modifier)),
    keyParts[0],
  ].join("+");
}

export function isAllowedSingleShortcutKey(parts: string[]): boolean {
  if (parts.length !== 1) {
    return false;
  }

  const key = parts[0];
  const functionKeyMatch = key.match(/^F(\d{1,2})$/);
  const functionKeyNumber = functionKeyMatch ? Number(functionKeyMatch[1]) : NaN;
  return (
    ["PrintScreen", "Pause", "Insert", "ScrollLock"].includes(key) ||
    (Number.isInteger(functionKeyNumber) &&
      functionKeyNumber >= 1 &&
      functionKeyNumber <= 24)
  );
}

/**
 * Get label for shortcut target
 */
export function shortcutTargetLabel(target: ShortcutRecorderTarget): string {
  return target === "launcher" ? "主快捷键" : "AI 快捷键";
}

export function defaultShortcutForTarget(target: ShortcutRecorderTarget): string {
  return target === "launcher" ? DEFAULT_LAUNCHER_SHORTCUT : DEFAULT_AI_SHORTCUT;
}

export function shortcutValueForTarget(
  target: ShortcutRecorderTarget,
  launcherShortcut: string,
  aiShortcut: string,
): string {
  return target === "launcher" ? launcherShortcut : aiShortcut;
}
