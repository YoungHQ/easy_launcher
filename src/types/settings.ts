// 设置相关类型定义

export type ShortcutStatus = {
  shortcut: string;
  registered: boolean;
  message: string;
};

export type PathValidationStatus = {
  ok: boolean;
  message: string;
};

export type StorageStatus = {
  dataDir: string;
  databasePath: string;
  initialized: boolean;
};

export type EverythingStatus = {
  installed: boolean;
  running: boolean;
  ipcAvailable: boolean;
  httpAvailable: boolean;
  installPath?: string;
  message: string;
};

export type EverythingStatusGuide = {
  tone: "ok" | "warning" | "neutral";
  title: string;
  detail: string;
};

export type SearchSourceSettings = {
  apps: boolean;
  files: boolean;
  calculator: boolean;
  system: boolean;
  ai: boolean;
  phrase: boolean;
  webSearch: boolean;
  tools: boolean;
};

export type SearchWeightSettings = {
  apps: number;
  files: number;
  calculator: number;
  system: number;
  ai: number;
  phrase: number;
  webSearch: number;
  tools: number;
};

export type PasswordOptions = {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  digits: boolean;
  hyphen: boolean;
  underscore: boolean;
  special: boolean;
  brackets: boolean;
};

export type EverythingSearchOptions = {
  fullPath: boolean;
  searchContent: boolean;
};

export type UpdateCheckResult = {
  currentVersion: string;
  latestVersion?: string | null;
  latestTag?: string | null;
  releaseName?: string | null;
  releaseUrl?: string | null;
  publishedAt?: string | null;
  isNewer?: boolean | null;
  isPrerelease: boolean;
  assetName?: string | null;
  assetDownloadUrl?: string | null;
  error?: string | null;
};

export type UpdateStatusGuide = {
  tone: "ok" | "warning" | "neutral";
  title: string;
  detail: string;
};

export type ConfigExportResult = {
  path: string;
  settingCount: number;
};

export type ConfigImportResult = {
  importedCount: number;
  ignoredCount: number;
};

export type ConfigImportScriptPreview = {
  name: string;
  shell?: CustomCommandShell | null;
  keepWindow?: boolean | null;
  executionPolicy?: CustomCommandExecutionPolicy | null;
  target: string;
};

export type ConfigImportPreviewResult = {
  scriptCount: number;
  scripts: ConfigImportScriptPreview[];
};

export type CustomCommand = {
  id: string;
  name: string;
  commandType: CustomCommandType;
  target: string;
  shell?: CustomCommandShell | null;
  keepWindow?: boolean | null;
  executionPolicy?: CustomCommandExecutionPolicy | null;
  createdAt: string;
  updatedAt: string;
};

export type CustomCommandType = "url" | "file" | "program" | "script";
export type CustomCommandShell = "cmd" | "powershell" | "pwsh";
export type CustomCommandExecutionPolicy = "default" | "remoteSigned" | "bypass";

export type CustomCommandDraft = {
  id?: string;
  name: string;
  commandType: CustomCommandType;
  target: string;
  shell?: CustomCommandShell | null;
  keepWindow?: boolean | null;
  executionPolicy?: CustomCommandExecutionPolicy | null;
};

export type Phrase = {
  id: string;
  title: string;
  text: string;
  createdAt: string;
  updatedAt: string;
  useCount: number;
};

export type PhraseDraft = {
  id?: string;
  title: string;
  text: string;
};

export type WebSearchTemplate = {
  id: string;
  keyword: string;
  name: string;
  urlTemplate: string;
  createdAt: string;
  updatedAt: string;
};

export type WebSearchTemplateDraft = {
  id?: string;
  keyword: string;
  name: string;
  urlTemplate: string;
};

export type WebSearchTemplatePreset = {
  id: string;
  label: string;
  keyword: string;
  name: string;
  urlTemplate: string;
};

export type WebSearchUrlTemplateCandidate = {
  id: string;
  paramName: string;
  paramValue: string;
  keyword: string;
  name: string;
  urlTemplate: string;
};

export type ExclusionMatchType = "id" | "prefix" | "glob";
export type StoredExclusionMatchType = ExclusionMatchType | "result_id" | "path_pattern";

export type ExclusionRule = {
  id: string;
  matchType: StoredExclusionMatchType;
  pattern: string;
  createdAt: string;
  updatedAt: string;
};

export type ExclusionRuleDraft = {
  id?: string;
  matchType: ExclusionMatchType;
  pattern: string;
};

export type PinnedResult = {
  resultId: string;
  kind: string;
  title: string;
  target: string;
  createdAt: string;
  updatedAt: string;
};

export type ResultAlias = {
  alias: string;
  normalizedAlias: string;
  resultId: string;
  kind: string;
  title: string;
  target: string;
  createdAt: string;
  updatedAt: string;
};

export type SettingsSection =
  | "general"
  | "search"
  | "tools"
  | "slashBoard"
  | "ai"
  | "selection"
  | "commands"
  | "phrases"
  | "webSearch"
  | "exclusions"
  | "updates"
  | "backup";

export type SettingsFocusTarget = string;

export type SettingsQuickTarget = {
  id: string;
  label: string;
  meta: string;
  section: SettingsSection;
  focusId?: SettingsFocusTarget;
  aiTab?: "providers" | "assistants";
  keywords: string[];
};
