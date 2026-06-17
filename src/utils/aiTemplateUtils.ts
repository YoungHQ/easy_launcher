import type { CustomAiPromptTemplate } from "../types";

const TEMPLATE_PICKER_RECENT_SETTING_PREFIX = "templatePickerRecent_";
const TEMPLATE_PICKER_RECENT_LIMIT = 10;
const CUSTOM_AI_PROMPT_TEMPLATE_LIMIT = 20;
const AI_PROMPT_TEMPLATE_LABEL_MAX_CHARS = 30;
const AI_PROMPT_TEMPLATE_PROMPT_MAX_CHARS = 500;

export function templatePickerRecentSettingKey(recentKey: string): string {
  return `${TEMPLATE_PICKER_RECENT_SETTING_PREFIX}${recentKey}`;
}

export function normalizeTemplatePickerRecentIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  const ids: string[] = [];
  value.forEach((item) => {
    if (typeof item !== "string") {
      return;
    }
    const id = item.trim();
    if (!id || seen.has(id)) {
      return;
    }
    seen.add(id);
    ids.push(id);
  });
  return ids.slice(0, TEMPLATE_PICKER_RECENT_LIMIT);
}

export function parseTemplatePickerRecentSetting(value: string | null): string[] {
  if (!value) {
    return [];
  }

  try {
    return normalizeTemplatePickerRecentIds(JSON.parse(value) as unknown);
  } catch {
    return [];
  }
}

export function serializeTemplatePickerRecentSetting(actionIds: string[]): string {
  return JSON.stringify(normalizeTemplatePickerRecentIds(actionIds));
}

export function parseCustomAiPromptTemplates(value: string | null): CustomAiPromptTemplate[] {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    const seenIds = new Set<string>();
    const seenLabels = new Set<string>();
    const templates: CustomAiPromptTemplate[] = [];
    parsed.forEach((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return;
      }
      const record = item as Record<string, unknown>;
      const id = typeof record.id === "string" ? record.id.trim() : "";
      const label = typeof record.label === "string" ? record.label.trim() : "";
      const prompt = typeof record.prompt === "string" ? record.prompt.trim() : "";
      if (!id || !label || !prompt || seenIds.has(id) || seenLabels.has(label.toLowerCase())) {
        return;
      }
      seenIds.add(id);
      seenLabels.add(label.toLowerCase());
      templates.push({
        id,
        label: label.slice(0, AI_PROMPT_TEMPLATE_LABEL_MAX_CHARS),
        prompt: prompt.slice(0, AI_PROMPT_TEMPLATE_PROMPT_MAX_CHARS),
      });
    });
    return templates.slice(0, CUSTOM_AI_PROMPT_TEMPLATE_LIMIT);
  } catch {
    return [];
  }
}

export function serializeCustomAiPromptTemplates(templates: CustomAiPromptTemplate[]): string {
  return JSON.stringify(
    parseCustomAiPromptTemplates(
      JSON.stringify(templates.slice(0, CUSTOM_AI_PROMPT_TEMPLATE_LIMIT)),
    ),
  );
}

export function customAiPromptTemplatesEqual(
  left: CustomAiPromptTemplate[],
  right: CustomAiPromptTemplate[],
): boolean {
  return serializeCustomAiPromptTemplates(left) === serializeCustomAiPromptTemplates(right);
}

export function customAiPromptTemplateId(): string {
  return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function uniqueCustomAiPromptTemplateLabel(
  baseLabel: string,
  templates: CustomAiPromptTemplate[],
): string {
  const trimmedBase = (baseLabel.trim() || "自定义模板").slice(
    0,
    AI_PROMPT_TEMPLATE_LABEL_MAX_CHARS,
  );
  const used = new Set(templates.map((template) => template.label.toLowerCase()));
  if (!used.has(trimmedBase.toLowerCase())) {
    return trimmedBase;
  }

  for (let index = 2; index <= CUSTOM_AI_PROMPT_TEMPLATE_LIMIT + 1; index += 1) {
    const suffix = ` ${index}`;
    const candidate = `${trimmedBase.slice(
      0,
      Math.max(1, AI_PROMPT_TEMPLATE_LABEL_MAX_CHARS - suffix.length),
    )}${suffix}`;
    if (!used.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  return `${trimmedBase.slice(0, AI_PROMPT_TEMPLATE_LABEL_MAX_CHARS - 2)} *`;
}

export function focusFirstEnabledMenuButton(menu: HTMLElement | null) {
  window.setTimeout(() => {
    menu?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, 0);
}

export function focusNextMenuButton(menu: HTMLElement | null, direction: 1 | -1) {
  if (!menu) {
    return;
  }

  const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
  if (buttons.length === 0) {
    return;
  }

  const currentIndex = buttons.findIndex((button) => button === document.activeElement);
  const nextIndex =
    currentIndex < 0
      ? 0
      : (currentIndex + direction + buttons.length) % buttons.length;
  buttons[nextIndex]?.focus();
}
