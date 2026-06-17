import type {
  SearchWeightSettings,
  PasswordOptions,
  WebSearchTemplatePreset,
  SettingsSection,
} from "../types/settings";
import type { AiProviderTemplate, AiPromptTemplate } from "../types/ai";
import type { SettingsGroup } from "../types/common";

// Shortcuts
export const DEFAULT_LAUNCHER_SHORTCUT = "Alt+1";
export const DEFAULT_AI_SHORTCUT = "Alt+3";

// Window sizes
export const LAUNCHER_WINDOW_WIDTH = 728;
export const SETTINGS_WINDOW_WIDTH = 960;

// Search weights
export const DEFAULT_SEARCH_WEIGHTS: SearchWeightSettings = {
  apps: 1,
  files: 1,
  calculator: 1,
  system: 1,
  ai: 1,
  phrase: 1,
  webSearch: 1,
  tools: 1,
};

// Password generator
export const DEFAULT_PASSWORD_OPTIONS: PasswordOptions = {
  length: 16,
  uppercase: true,
  lowercase: true,
  digits: true,
  hyphen: false,
  underscore: false,
  special: true,
  brackets: false,
};

// AI Provider templates
export const aiProviderTemplates: AiProviderTemplate[] = [
  {
    id: "openai",
    label: "OpenAI",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    detail: "官方 OpenAI API",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    detail: "DeepSeek OpenAI 兼容接口",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    detail: "多模型路由服务",
  },
  {
    id: "siliconflow",
    label: "SiliconFlow",
    name: "SiliconFlow",
    baseUrl: "https://api.siliconflow.cn/v1",
    detail: "硅基流动 OpenAI 兼容接口",
  },
  {
    id: "ollama",
    label: "Ollama",
    name: "Ollama",
    baseUrl: "http://localhost:11434/v1",
    detail: "本机 Ollama OpenAI 兼容端点",
  },
  {
    id: "lm-studio",
    label: "LM Studio",
    name: "LM Studio",
    baseUrl: "http://localhost:1234/v1",
    detail: "本机 LM Studio OpenAI 兼容端点",
  },
];

// Web search
export const DEFAULT_WEB_SEARCH_URL_TEMPLATE = "https://www.bing.com/search?q={query}";

// Slash board
export const slashBoardAliasPresets = ["/", "`", ","];
export const reservedAliasKeywords = new Set([
  "app",
  "apps",
  "a",
  "file",
  "files",
  "f",
  "cmd",
  "command",
  "commands",
  "sys",
  "system",
  "calc",
  "calculator",
  "text",
  "phrase",
  "phrases",
  "snippet",
  "snippets",
  "ai",
  "gpt",
  "web",
  "www",
  "enc",
  "dec",
  "pwd",
  "time",
  "tools",
]);

// AI Prompt templates
export const aiPromptTemplates: AiPromptTemplate[] = [
  {
    id: "translation",
    label: "翻译",
    prompt:
      "你是专业翻译助手。请自动判断用户提供文本的主要语言：英文翻译为简体中文，中文翻译为英文，其他语言默认翻译为简体中文。保留原意、术语、数字、代码和格式。只输出译文，不要解释。",
  },
  {
    id: "summary",
    label: "总结",
    prompt: "你是总结助手。请用简体中文总结用户提供的文本，提炼关键结论、事实和行动项，控制在 5 条要点以内。",
  },
  {
    id: "explain",
    label: "解释",
    prompt:
      "你是专业解释助手。请围绕用户提供的文本解释相关专业知识，说明背景、关键概念、原因和影响。表达要准确、清楚，适合非专业读者理解。",
  },
  {
    id: "polish",
    label: "润色",
    prompt: "你是中文润色助手。请在不改变原意的前提下，让用户提供的文本更清晰、自然、专业。只输出润色后的文本。",
  },
  {
    id: "key-points",
    label: "要点",
    prompt: "你是要点提取助手。请从用户提供的文本中提取核心要点、重要数字、结论和待办事项，用简洁列表输出。",
  },
];

// AI Prompt template settings
export const CUSTOM_AI_PROMPT_TEMPLATES_SETTING_KEY = "ai.prompt.custom_templates";
export const CUSTOM_AI_PROMPT_TEMPLATE_LIMIT = 12;
export const AI_PROMPT_TEMPLATE_LABEL_MAX_CHARS = 24;
export const AI_PROMPT_TEMPLATE_PROMPT_MAX_CHARS = 20_000;

// Default AI prompts by assistant ID
export const defaultAiPromptByAssistantId: Record<string, string> = {
  "translation-assistant": aiPromptTemplates[0].prompt,
  "summary-assistant": aiPromptTemplates[1].prompt,
  "professional-explanation-assistant": aiPromptTemplates[2].prompt,
  "polish-assistant": aiPromptTemplates[3].prompt,
  "key-points-assistant": aiPromptTemplates[4].prompt,
};

// Web search template presets
export const webSearchTemplatePresets: WebSearchTemplatePreset[] = [
  {
    id: "bing",
    label: "Bing",
    keyword: "web",
    name: "Bing",
    urlTemplate: DEFAULT_WEB_SEARCH_URL_TEMPLATE,
  },
  {
    id: "google",
    label: "Google",
    keyword: "g",
    name: "Google",
    urlTemplate: "https://www.google.com/search?q={query}",
  },
  {
    id: "github",
    label: "GitHub",
    keyword: "gh",
    name: "GitHub",
    urlTemplate: "https://github.com/search?q={query}",
  },
  {
    id: "mdn",
    label: "MDN",
    keyword: "mdn",
    name: "MDN",
    urlTemplate: "https://developer.mozilla.org/search?q={query}",
  },
  {
    id: "npm",
    label: "npm",
    keyword: "npm",
    name: "npm",
    urlTemplate: "https://www.npmjs.com/search?q={query}",
  },
];

// Template picker
export const TEMPLATE_PICKER_RECENT_LIMIT = 4;
export const TEMPLATE_PICKER_RECENT_SETTING_PREFIX = "ui.template_picker_recent.";

// Settings sections
export const settingsSections: { id: SettingsSection; label: string; meta: string; group: SettingsGroup }[] = [
  { id: "general", label: "通用", meta: "快捷键、系统", group: "core" },
  { id: "search", label: "搜索", meta: "来源、权重", group: "core" },
  { id: "tools", label: "工具", meta: "密码、转换", group: "core" },
  { id: "slashBoard", label: "菜单", meta: "Slash Board", group: "core" },
  { id: "ai", label: "AI", meta: "模型、助手", group: "ai" },
  { id: "selection", label: "划词", meta: "触发、浮窗", group: "ai" },
  { id: "commands", label: "命令", meta: "固定入口", group: "entries" },
  { id: "phrases", label: "短语", meta: "常用文本", group: "entries" },
  { id: "webSearch", label: "网页", meta: "搜索模板", group: "entries" },
  { id: "exclusions", label: "隐藏", meta: "排除规则", group: "entries" },
  { id: "updates", label: "更新", meta: "版本、Release", group: "system" },
  { id: "backup", label: "配置", meta: "导入导出", group: "system" },
];

export const settingsGroupLabels: { id: SettingsGroup; label: string }[] = [
  { id: "core", label: "基础" },
  { id: "ai", label: "AI 与划词" },
  { id: "entries", label: "入口与文本" },
  { id: "system", label: "系统与维护" },
];
