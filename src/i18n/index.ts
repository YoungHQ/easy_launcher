import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { BaseDirectory, exists, readTextFile } from '@tauri-apps/plugin-fs';
import { initializeLocaleFiles } from './locale-manager';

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

// 从 localStorage 读取语言偏好
function getStoredLanguage(): LanguagePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const stored = localStorage.getItem('language');
    return normalizeLanguagePreference(stored);
  } catch {
    return 'system';
  }
}

// 动态加载语言文件
// 优先级：AppData（用户自定义）> Resource（内置）
async function loadLocaleFile(language: DisplayLanguage): Promise<Record<string, any>> {
  try {
    // 1. 优先从 AppData 读取（用户可编辑）
    const appDataPath = `locales/${language}.json`;
    const appDataExists = await exists(appDataPath, { baseDir: BaseDirectory.AppData });

    if (appDataExists) {
      const content = await readTextFile(appDataPath, { baseDir: BaseDirectory.AppData });
      console.log(`✓ Loaded locale from AppData: ${language}.json`);
      return JSON.parse(content);
    }

    // 2. 回退到 Resource 目录（打包后的内置文件）
    const resourcePath = `locales/${language}.json`;
    const resourceExists = await exists(resourcePath, { baseDir: BaseDirectory.Resource });

    if (resourceExists) {
      const content = await readTextFile(resourcePath, { baseDir: BaseDirectory.Resource });
      console.log(`✓ Loaded locale from Resource: ${language}.json`);
      return JSON.parse(content);
    }

    throw new Error(`Locale file not found: ${language}.json`);
  } catch (error) {
    console.error(`Failed to load locale ${language}:`, error);
    // 回退到空对象，避免应用崩溃
    return {};
  }
}

// 异步初始化 i18n
export async function initializeI18n() {
  // 首次启动时，复制 locale 文件到 AppData
  await initializeLocaleFiles();

  const preference = getStoredLanguage();
  const language = resolveDisplayLanguage(preference);

  // 加载当前语言和备用语言
  const [currentLocale, fallbackLocale] = await Promise.all([
    loadLocaleFile(language),
    language !== 'zh-CN' ? loadLocaleFile('zh-CN') : Promise.resolve({})
  ]);

  await i18n
    .use(initReactI18next)
    .init({
      resources: {
        [language]: { translation: currentLocale },
        'zh-CN': { translation: language === 'zh-CN' ? currentLocale : fallbackLocale }
      },
      lng: language,
      fallbackLng: 'zh-CN',
      interpolation: {
        escapeValue: false
      }
    });

  console.log(`✓ i18n initialized with language: ${language}`);
  return i18n;
}

// 重新加载语言文件（用于热重载）
export async function reloadLocale(language: DisplayLanguage) {
  const locale = await loadLocaleFile(language);
  i18n.addResourceBundle(language, 'translation', locale, true, true);
  await i18n.changeLanguage(language);
  console.log(`✓ Reloaded locale: ${language}`);
}

export default i18n;
