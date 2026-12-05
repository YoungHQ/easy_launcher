export type LanguagePreference = "system" | "zh-CN" | "en-US";
export type DisplayLanguage = "zh-CN" | "en-US";

const LANGUAGE_SETTING_VALUES = new Set<LanguagePreference>(["system", "zh-CN", "en-US"]);

function isChineseLocale(locale: string): boolean {
  return locale.trim().toLowerCase().startsWith("zh");
}

export function normalizeLanguagePreference(value?: string | null): LanguagePreference {
  return value && LANGUAGE_SETTING_VALUES.has(value as LanguagePreference)
    ? (value as LanguagePreference)
    : "system";
}

export function resolveDisplayLanguage(preference: LanguagePreference): DisplayLanguage {
  if (preference === "zh-CN" || preference === "en-US") {
    return preference;
  }

  const languages =
    typeof navigator === "undefined"
      ? []
      : navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];

  return languages.some((language) => isChineseLocale(language)) ? "zh-CN" : "en-US";
}
