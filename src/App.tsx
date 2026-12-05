import { useEffect, useMemo, useRef, useState } from "react";
import type {
  ReactNode,
} from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import {
  normalizeLanguagePreference,
  resolveDisplayLanguage,
  type LanguagePreference,
} from "./i18n/language";
import { useDisplayTranslations } from "./i18n/runtimeTranslations";
import { Markdown } from "./markdown";
import { ErrorNotice } from "./components/common/ErrorNotice";
import { ToggleButton } from "./components/common/ToggleButton";
import { ConflictBadge } from "./components/common/ConflictBadge";
import { InlineRename } from "./components/common/InlineRename";
import { NumericStepper } from "./components/common/NumericStepper";
import { WeightInput } from "./components/common/WeightInput";
import { SegmentedControl } from "./components/common/SegmentedControl";
import { TodoReminderApp } from "./components/todo/TodoReminderApp";
import { TodoDraftPanel } from "./components/todo/TodoDraftPanel";
import { SelectionAssistantApp } from "./components/selection/SelectionAssistantApp";
import { AiProviderSection } from "./components/settings/AiProviderSection";
import { AiAssistantSection } from "./components/settings/AiAssistantSection";
import { SearchSection } from "./components/settings/SearchSection";
import { ToolsSection } from "./components/settings/ToolsSection";
import { SlashBoardSection } from "./components/settings/SlashBoardSection";
import { SelectionSection } from "./components/settings/SelectionSection";
import { WebSearchSection } from "./components/settings/WebSearchSection";
import { ExclusionsSection } from "./components/settings/ExclusionsSection";
import { CommandsSection } from "./components/settings/CommandsSection";
import { PhrasesSection } from "./components/settings/PhrasesSection";
import { GeneralSection } from "./components/settings/GeneralSection";
import { BackupSection } from "./components/settings/BackupSection";
import { UpdatesSection } from "./components/settings/UpdatesSection";
import { ResultRow } from "./components/ResultRow";
import {
  SettingsEmpty,
  OrderControls,
  AiProviderFormActions,
  TemplatePickerActions,
  SettingsActionGroup,
  ActionStatus,
  ShortcutRecorder,
  PathInput,
} from "./components/settings/shared";
import { errorMessage } from "./utils/errorMessage";
import {
  DEFAULT_LAUNCHER_SHORTCUT,
  DEFAULT_AI_SHORTCUT,
  DEFAULT_SEARCH_WEIGHTS,
  DEFAULT_PASSWORD_OPTIONS,
  aiProviderTemplates,
  DEFAULT_WEB_SEARCH_URL_TEMPLATE,
  slashBoardAliasPresets,
  reservedAliasKeywords,
  aiPromptTemplates,
  webSearchTemplatePresets,
  TEMPLATE_PICKER_RECENT_LIMIT,
  TEMPLATE_PICKER_RECENT_SETTING_PREFIX,
  settingsSections,
  settingsGroupLabels,
} from "./constants/appConstants";
import {
  compareSelectionActionRows,
  compareAiAssistantsForSettings,
  compareAiProvidersForSettings,
  reindexSelectionActionRows,
  reindexAiAssistants,
  reindexAiProviders
} from "./utils/comparators";
import {
  mergeSelectionActions,
  mergeAiProviders,
} from "./utils/mergers";
import { useSortableList } from "./hooks/useSortableList";
import { useTodoActions } from "./hooks/useTodoActions";
import { useMainWindowAutoResize } from "./hooks/useMainWindowAutoResize";
import { useAiMessageAutoScroll } from "./hooks/useAiMessageAutoScroll";
import { useActionNoticeActions } from "./hooks/useActionNoticeActions";
import { useSettingsPanelNavigation } from "./hooks/useSettingsPanelNavigation";
import { useCustomCommandActions } from "./hooks/useCustomCommandActions";
import { usePhraseActions } from "./hooks/usePhraseActions";
import { useWebSearchTemplateActions } from "./hooks/useWebSearchTemplateActions";
import { useExclusionRuleActions } from "./hooks/useExclusionRuleActions";
import { useSearchSettingsActions } from "./hooks/useSearchSettingsActions";
import { useToolSettingsActions } from "./hooks/useToolSettingsActions";
import { useBackupSettingsActions } from "./hooks/useBackupSettingsActions";
import { useUpdateSettingsActions } from "./hooks/useUpdateSettingsActions";
import { useAiProviderActions } from "./hooks/useAiProviderActions";
import { useAiModelActions } from "./hooks/useAiModelActions";
import { useAiAssistantActions } from "./hooks/useAiAssistantActions";
import { useAiChatActions } from "./hooks/useAiChatActions";
import { useResultActions } from "./hooks/useResultActions";
import { useAppDataLoader } from "./hooks/useAppDataLoader";
import { useAppEventListeners } from "./hooks/useAppEventListeners";
import { useSearchInputEffects } from "./hooks/useSearchInputEffects";
import { createOrderSavedNotice } from "./utils/orderNoticeUtils";
import {
  customCommandTypeFromCandidate,
} from "./utils/resultUtils";
import {
  cacheResultIcons,
  cachedIconPathForResult,
  resultIconCacheKeys,
  normalizeResultIconPath,
  fileSrcForIconPath,
  appendIconRetryParam,
} from "./utils/iconUtils";
import {
  commandNameFromUrl,
  previewText,
  fileNameFromPath,
  firstClipboardToken,
} from "./utils/urlUtils";
import {
  modelBindingValue,
  parseModelBindingValue,
  providerModelProfileId,
  profileIdToModelBindingValue,
  assistantModelSummary,
  inferProviderName,
  aiProviderNameSuggestionForBaseUrl,
  aiProviderTemplateForBaseUrl,
  assistantIconLabel,
  assistantIconInputValue,
  normalizeAssistantIconId,
} from "./utils/aiUtils";
import {
  formatDateTime,
  formatModifiedTime,
} from "./utils/dateTimeUtils";
import {
  previewDisplayText,
  formatFileSize,
} from "./utils/formatUtils";
import {
  conflictBadgeItemsFromSources,
} from "./utils/conflictUtils";
import {
  slashBoardScopesFromSettings,
  slashBoardScopePrefix,
} from "./utils/slashBoardUtils";
import {
  settingsTargetsForQuery,
  settingsSearchResult,
  settingsTargetResult,
  isSettingsLauncherQuery,
  settingsLauncherQueryText,
  settingsQueryTokens,
  settingsTargetSearchText,
  settingsLauncherResults,
} from "./utils/settingsUtils";
import {
  autoGrowTextarea,
} from "./utils/navigationUtils";
import {
  handleContextNavigation,
  handleResultNavigation,
  handleSlashBoardNavigation,
  handleTodoDraftNavigation,
} from "./utils/navigationHandlers";
import {
  shortcutLabelFromKeyboardEvent,
  shortcutKeyFromEvent,
  shortcutValidationMessage,
  normalizeShortcutLabelForUi,
  shortcutMigrationSuggestion,
  shortcutLabelPartsForUi,
  normalizeShortcutPartsForUi,
  isAllowedSingleShortcutKey,
  shortcutTargetLabel,
  defaultShortcutForTarget,
  shortcutValueForTarget,
} from "./utils/shortcutUtils";
import {
  todoPresetOption,
  todoListEmptyMessage,
} from "./utils/todoUtils";
import {
  isCarryInCandidate,
  carryInSnapshotStatus,
} from "./utils/resultUtils";
import {
  templatePickerRecentSettingKey,
  normalizeTemplatePickerRecentIds,
  parseTemplatePickerRecentSetting,
  serializeTemplatePickerRecentSetting,
} from "./utils/aiTemplateUtils";
import {
  resultActionLabel,
} from "./utils/quickEntryUtils";
import {
  resultIcon,
  webSearchIcon,
  extensionFromPath,
  fileExtensionIcon,
  formatFileMetadata,
} from "./utils/resultIconUtils";
import {
  everythingStatusGuideFromStatus,
  updateStatusGuideFromResult,
} from "./utils/statusGuideUtils";
import {
  mergeResultsPreservingIcons,
} from "./utils/resultMergeUtils";
import {
  pathInputAcceptLabel,
  pathInputAcceptsValue,
  shouldValidatePathInputValue,
  droppedPathCandidate,
  localPathFromDroppedText,
  carryInForPathInput,
} from "./utils/pathInputUtils";
import {
  normalizeExclusionMatchType,
  exclusionMatchTypeLabel,
} from "./utils/exclusionUtils";
import {
  contextActionResult,
} from "./utils/contextActionUtils";
import {
  everythingSearchOptionsEqual,
  passwordOptionsEqual,
  slashBoardScopeSettingsEqual,
} from "./utils/equality";
import { assistantToDraft } from "./utils/converters";
import {
  isResultKind,
  isExecutablePath,
  isUrlLike,
  isDirectoryResult,
  isSlashBoardAliasQuery,
  integerFromInput,
  escapeRegExp,
  isBuiltinSelectionAssistantId,
} from "./utils/validators";
import { isInteractiveDragTarget } from "./utils/windowDragUtils";
import {
  SELECTION_MARK_LIMIT_MIN,
  SELECTION_MARK_LIMIT_DEFAULT,
  SELECTION_MARK_LIMIT_MAX,
} from "./constants/ai";
import { aiAssistantIconPresets } from "./constants/aiAssistantIconPresets";


import type {
  ResultKind,
  ActionKind,
  SearchResult,
  FileMetadata,
  ShortcutStatus,
  PathValidationStatus,
  StorageStatus,
  EverythingStatus,
  SelectionCaptureResult,
  EverythingStatusGuide,
  TodoReminderPayload,
  SelectionMark,
  SelectionTriggerMode,
  ViewMode,
  AiSettingsTab,
  LanguageOption,
  SlashBoardScope,
  SlashBoardScopeSetting,
  AiModelProfile,
  AiProvider,
  AiProviderDraft,
  AiProviderSetupStepState,
  AiProviderSetupStep,
  AiProviderSetupAction,
  TemplatePickerAction,
  SettingsEmptyAction,
  SettingsAction,
  AiProviderModel,
  AiSelectionAction,
  AiAssistant,
  AiAssistantDraft,
  CustomAiPromptTemplate,
  AiConversation,
  AiMessage,
  SearchSourceSettings,
  SearchWeightSettings,
  PasswordOptions,
  EverythingSearchOptions,
  UpdateCheckResult,
  CustomCommand,
  CustomCommandType,
  CustomCommandDraft,
  Phrase,
  PhraseDraft,
  WebSearchTemplate,
  WebSearchTemplateDraft,
  WebSearchUrlTemplateCandidate,
  ConflictTone,
  ConflictTarget,
  ConflictSource,
  ConflictBadgeItem,
  ExclusionMatchType,
  StoredExclusionMatchType,
  ExclusionRule,
  ExclusionRuleDraft,
  PinnedResult,
  ResultAlias,
  ResultContextSession,
  IconCacheStatus,
  IconCacheClearResult,
  ErrorScope,
  SettingsSection,
  SettingsFocusTarget,
  SettingsQuickTarget,
  CarryInSnapshot,
  ActionNoticeAction,
  ActionNotice,
  NumericStepperPreset,
  ShortcutRecorderTarget,
  PathInputAccept,
  PathInputAction,
  PathInputCarryIn,
  DroppedPathCandidate,
  AppError,
  SettingsGroup,
  NavMove,
} from "./types";


const kindMarks: Record<ResultKind, string> = {
  app: "A",
  file: "F",
  command: ">",
  calculator: "=",
  aiAction: "AI",
  webSearch: "WEB",
  tool: "T",
};

const actionLabels: Record<ActionKind, string> = {
  launchApp: "启动",
  openFile: "打开",
  runCommand: "运行",
  copyText: "复制",
  aiTranslate: "翻译",
  aiSummarize: "总结",
  openUrl: "打开",
};

const RESULT_PAGE_STEP = 5;
const templatePickerRecentMemory = new Map<string, string[]>();

const settingsQuickTargets: SettingsQuickTarget[] = [
  {
    id: "shortcut",
    label: "主快捷键",
    meta: "通用 · 呼出启动器",
    section: "general",
    focusId: "shortcut",
    keywords: ["快捷键", "hotkey", "shortcut", "启动器", "launcher", "option shortcut"],
  },
  {
    id: "ai-shortcut",
    label: "AI 快捷键",
    meta: "通用 · 打开 AI 面板",
    section: "general",
    focusId: "aiShortcut",
    keywords: ["ai 快捷键", "ai shortcut", "hotkey", "alt3"],
  },
  {
    id: "editor",
    label: "文件 / 目录编辑器",
    meta: "搜索 · 右键用配置编辑器打开",
    section: "search",
    focusId: "fileEditor",
    keywords: ["编辑器", "editor", "file editor", "folder editor", "vscode", "path"],
  },
  {
    id: "everything",
    label: "Everything 程序路径",
    meta: "搜索 · 文件搜索集成",
    section: "search",
    focusId: "everythingPath",
    keywords: ["everything", "文件搜索", "搜索路径", "程序路径"],
  },
  {
    id: "everything-options",
    label: "Everything 查询选项",
    meta: "搜索 · 全路径 / 内容搜索",
    section: "search",
    focusId: "everythingOptions",
    keywords: ["everything", "全路径", "full path", "内容", "content", "高级", "查询"],
  },
  {
    id: "weights",
    label: "搜索权重",
    meta: "搜索 · 排序偏好",
    section: "search",
    focusId: "searchWeights",
    keywords: ["权重", "weight", "ranking", "排序", "搜索源"],
  },
  {
    id: "alias",
    label: "Slash Board Alias",
    meta: "工具 · 快捷入口触发词",
    section: "tools",
    focusId: "toolAlias",
    keywords: ["slash", "alias", "入口", "快捷入口", "工具"],
  },
  {
    id: "password",
    label: "随机密码默认长度",
    meta: "工具 · pwd 生成策略",
    section: "tools",
    focusId: "passwordLength",
    keywords: ["密码", "password", "pwd", "长度"],
  },
  {
    id: "ai-provider",
    label: "AI 供应商",
    meta: "AI · Base URL / API Key",
    section: "ai",
    aiTab: "providers",
    focusId: "aiProviderName",
    keywords: ["ai", "api", "key", "apikey", "base url", "供应商", "模型"],
  },
  {
    id: "ai-model",
    label: "AI 模型",
    meta: "AI · 获取或手动添加模型",
    section: "ai",
    aiTab: "providers",
    focusId: "aiModelSearch",
    keywords: ["model", "模型", "获取模型", "手动添加模型"],
  },
  {
    id: "ai-assistant",
    label: "AI 助手",
    meta: "AI · 名称、图标和提示词",
    section: "ai",
    aiTab: "assistants",
    focusId: "aiAssistantName",
    keywords: ["assistant", "助手", "提示词", "prompt", "系统提示词"],
  },
  {
    id: "selection",
    label: "划词 AI",
    meta: "划词 · 触发、浮窗和记录",
    section: "selection",
    focusId: "selectionMarksSection",
    keywords: ["划词", "selection", "mark", "记录", "记录上限", "划词记录", "浮窗"],
  },
  {
    id: "commands",
    label: "自定义命令",
    meta: "命令 · 固定入口",
    section: "commands",
    focusId: "commandName",
    keywords: ["命令", "command", "custom", "固定入口"],
  },
  {
    id: "phrases",
    label: "快捷短语",
    meta: "短语 · 常用文本",
    section: "phrases",
    focusId: "phraseTitle",
    keywords: ["短语", "phrase", "文本", "常用文本"],
  },
  {
    id: "web-search",
    label: "网页搜索模板",
    meta: "网页 · 关键词和 URL 模板",
    section: "webSearch",
    focusId: "webSearchKeyword",
    keywords: ["网页", "web", "search", "模板", "url", "query"],
  },
  {
    id: "exclusions",
    label: "隐藏规则",
    meta: "隐藏 · 排除结果或路径",
    section: "exclusions",
    focusId: "exclusionPattern",
    keywords: ["隐藏", "排除", "exclude", "hide", "规则", "过滤"],
  },
  {
    id: "updates",
    label: "更新检查",
    meta: "更新 · Release 和预发布",
    section: "updates",
    focusId: "checkUpdates",
    keywords: ["更新", "update", "release", "版本"],
  },
  {
    id: "backup",
    label: "配置导入导出",
    meta: "配置 · JSON 备份",
    section: "backup",
    focusId: "importPath",
    keywords: ["配置", "导入", "导出", "backup", "import", "export", "json"],
  },
];

const frequentSettingsTargetIds = ["shortcut", "ai-provider", "editor", "exclusions"];
const CARRY_IN_SNAPSHOT_TTL_MS = 10 * 60 * 1000;

const slashBoardScopes: { id: SlashBoardScope; label: string; title: string; subtitle: string }[] = [
  { id: "all", label: "All", title: "All", subtitle: "综合" },
  { id: "run", label: "Run", title: "Run", subtitle: "命令" },
  { id: "phrase", label: "Text", title: "Text", subtitle: "快捷短语" },
  { id: "mark", label: "Mark", title: "Mark", subtitle: "划词短语" },
  { id: "web", label: "Web", title: "Web", subtitle: "网页" },
  { id: "tools", label: "Tools", title: "Tools", subtitle: "工具" },
  { id: "recent", label: "Recent", title: "Recent", subtitle: "最近打开" },
  { id: "open", label: "Open", title: "Open", subtitle: "常用打开" },
  { id: "system", label: "System", title: "System", subtitle: "系统" },
];
const defaultSlashBoardScopeSettings: SlashBoardScopeSetting[] = slashBoardScopes.map((scope) => ({
  id: scope.id,
  visible: true,
}));

function App() {
  const label = getCurrentWindow().label;
  if (label === "selection") {
    return <SelectionAssistantApp />;
  }
  if (label === "reminder") {
    return <TodoReminderApp />;
  }
  return <MainApp />;
}

function MainApp() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [resultsRevision, setResultsRevision] = useState(0);
  const resultIconPathsRef = useRef<Map<string, string>>(new Map());
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [slashBoardScope, setSlashBoardScope] = useState<SlashBoardScope>("all");
  const [slashBoardScopeSettings, setSlashBoardScopeSettings] =
    useState<SlashBoardScopeSetting[]>(defaultSlashBoardScopeSettings);
  const [slashBoardResults, setSlashBoardResults] = useState<SearchResult[]>([]);
  const [slashBoardRevision, setSlashBoardRevision] = useState(0);
  const [launcherOpenRevision, setLauncherOpenRevision] = useState(0);
  const [backendMessage, setBackendMessage] = useState("后端未验证");
  const [shortcutStatus, setShortcutStatus] = useState<ShortcutStatus>({
    shortcut: DEFAULT_LAUNCHER_SHORTCUT,
    registered: false,
    message: `${DEFAULT_LAUNCHER_SHORTCUT} 用于呼出启动器`,
  });
  const [aiShortcutStatus, setAiShortcutStatus] = useState<ShortcutStatus>({
    shortcut: DEFAULT_AI_SHORTCUT,
    registered: false,
    message: `${DEFAULT_AI_SHORTCUT} 用于打开 AI 面板`,
  });
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null);
  const [everythingStatus, setEverythingStatus] = useState<EverythingStatus | null>(null);
  const [iconCacheStatus, setIconCacheStatus] = useState<IconCacheStatus | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("launcher");
  const [storedShortcut, setStoredShortcut] = useState(DEFAULT_LAUNCHER_SHORTCUT);
  const [shortcutInput, setShortcutInput] = useState(DEFAULT_LAUNCHER_SHORTCUT);
  const [fileEditorPath, setFileEditorPath] = useState("");
  const [folderEditorPath, setFolderEditorPath] = useState("");
  const [everythingExePath, setEverythingExePath] = useState("");
  const [selectionTriggerMode, setSelectionTriggerMode] =
    useState<SelectionTriggerMode>("ctrl_mouse");
  const [selectionEnabled, setSelectionEnabled] = useState(true);
  const [selectionMarkLimit, setSelectionMarkLimit] = useState(SELECTION_MARK_LIMIT_DEFAULT);
  const [selectionMarkLimitInput, setSelectionMarkLimitInput] = useState(
    String(SELECTION_MARK_LIMIT_DEFAULT),
  );
  const [selectionMarksOpen, setSelectionMarksOpen] = useState(false);
  const [doubleAltEnabled, setDoubleAltEnabled] = useState(true);
  const [startupEnabled, setStartupEnabled] = useState(false);
  const [languageOption, setLanguageOption] = useState<LanguageOption>("system");
  const [showSettings, setShowSettings] = useState(false);
  const [activeSettingsSection, setActiveSettingsSection] =
    useState<SettingsSection>("general");
  const [activeAiSettingsTab, setActiveAiSettingsTab] =
    useState<AiSettingsTab>("providers");
  const [aiShortcutInput, setAiShortcutInput] = useState(DEFAULT_AI_SHORTCUT);
  const [aiModelProfiles, setAiModelProfiles] = useState<AiModelProfile[]>([]);
  const [aiProviders, setAiProviders] = useState<AiProvider[]>([]);
  const [aiProviderModels, setAiProviderModels] = useState<AiProviderModel[]>([]);
  const [selectedAiProviderId, setSelectedAiProviderId] = useState<string | null>(null);
  const [aiProviderDraft, setAiProviderDraft] = useState<AiProviderDraft>({
    id: undefined,
    name: "本地 OpenAI 兼容接口",
    providerType: "openai_compatible",
    baseUrl: "",
    apiKey: "",
    enabled: true,
    sortOrder: 0,
  });
  const [aiModelSearch, setAiModelSearch] = useState("");
  const [manualAiModelName, setManualAiModelName] = useState("");
  const [showAiApiKey, setShowAiApiKey] = useState(false);
  const [aiProviderTestError, setAiProviderTestError] = useState<string | null>(null);
  const [lastTestedAiProviderId, setLastTestedAiProviderId] = useState<string | null>(null);
  const [aiSelectionActions, setAiSelectionActions] = useState<AiSelectionAction[]>([]);
  const [aiAssistants, setAiAssistants] = useState<AiAssistant[]>([]);
  const [aiConversations, setAiConversations] = useState<AiConversation[]>([]);
  const [aiMessages, setAiMessages] = useState<AiMessage[]>([]);
  const [selectedAiAssistantId, setSelectedAiAssistantId] = useState<string | null>(null);
  const [selectedAiConversationId, setSelectedAiConversationId] = useState<string | null>(null);
  const [renamingAiConversationId, setRenamingAiConversationId] = useState<string | null>(null);
  const [renamingAiConversationTitle, setRenamingAiConversationTitle] = useState("");
  const [aiInput, setAiInput] = useState("");
  const [activeAiRequestId, setActiveAiRequestId] = useState<string | null>(null);
  const [isFetchingAiModels, setIsFetchingAiModels] = useState(false);
  const [aiAssistantDraft, setAiAssistantDraft] = useState<AiAssistantDraft>({
    id: undefined,
    name: "默认助手",
    icon: "ai",
    description: "",
    modelProfileId: "",
    systemPrompt: "",
    enabled: true,
    sortOrder: 0,
  });
  const [customAiPromptTemplates, setCustomAiPromptTemplates] = useState<
    CustomAiPromptTemplate[]
  >([]);
  const [searchSources, setSearchSources] = useState<SearchSourceSettings>({
    apps: true,
    files: true,
    calculator: true,
    system: true,
    ai: true,
    phrase: true,
    webSearch: true,
    tools: true,
  });
  const [searchWeights, setSearchWeights] = useState<SearchWeightSettings>(
    DEFAULT_SEARCH_WEIGHTS,
  );
  const [savedPasswordOptions, setSavedPasswordOptions] = useState<PasswordOptions>(
    DEFAULT_PASSWORD_OPTIONS,
  );
  const [passwordOptions, setPasswordOptions] = useState<PasswordOptions>(
    DEFAULT_PASSWORD_OPTIONS,
  );
  const [toolMenuAlias, setToolMenuAlias] = useState("/");
  const [savedToolMenuAlias, setSavedToolMenuAlias] = useState("/");
  const [everythingSearchOptions, setEverythingSearchOptions] =
    useState<EverythingSearchOptions>({
      fullPath: false,
      searchContent: false,
    });
  const [everythingAdvancedOpen, setEverythingAdvancedOpen] = useState(false);
  const [appVersion, setAppVersion] = useState("0.2.0");
  const [includePrereleaseUpdates, setIncludePrereleaseUpdates] = useState(false);
  const [lastUpdateCheckAt, setLastUpdateCheckAt] = useState<string | null>(null);
  const [dismissedUpdateTag, setDismissedUpdateTag] = useState<string | null>(null);
  const [updateCheckResult, setUpdateCheckResult] = useState<UpdateCheckResult | null>(null);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [importPath, setImportPath] = useState("");
  const [lastExportPath, setLastExportPath] = useState("");
  const [customCommands, setCustomCommands] = useState<CustomCommand[]>([]);
  const [customCommandDraft, setCustomCommandDraft] = useState<CustomCommandDraft>({
    name: "",
    commandType: "script",
    target: "",
    shell: "cmd",
    keepWindow: true,
    executionPolicy: null,
  });
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [selectionMarks, setSelectionMarks] = useState<SelectionMark[]>([]);
  const [phraseDraft, setPhraseDraft] = useState<PhraseDraft>({
    title: "",
    text: "",
  });
  const [webSearchTemplates, setWebSearchTemplates] = useState<WebSearchTemplate[]>([]);
  const [webSearchTemplateDraft, setWebSearchTemplateDraft] = useState<WebSearchTemplateDraft>({
    keyword: "",
    name: "",
    urlTemplate: DEFAULT_WEB_SEARCH_URL_TEMPLATE,
  });
  const [webSearchUrlCandidates, setWebSearchUrlCandidates] = useState<
    WebSearchUrlTemplateCandidate[]
  >([]);
  const [exclusionRules, setExclusionRules] = useState<ExclusionRule[]>([]);
  const [exclusionRuleDraft, setExclusionRuleDraft] = useState<ExclusionRuleDraft>({
    matchType: "id",
    pattern: "",
  });
  const [pinnedResults, setPinnedResults] = useState<PinnedResult[]>([]);
  const [resultAliases, setResultAliases] = useState<ResultAlias[]>([]);
  const [smartRankingEnabled, setSmartRankingEnabled] = useState(true);
  const [actionNotice, setActionNotice] = useState<ActionNotice>({
    message: "输入关键词搜索",
  });
  const actionMessage = actionNotice.message;
  function setActionMessage(message: string) {
    setActionNotice({ message });
  }
  function setActionMessageWithActions(message: string, actions: ActionNoticeAction[]) {
    setActionNotice({ message, actions });
  }
  // True while a debounced query is in flight, so the search line can show a
  // thin progress bar instead of silently changing height as results stream in.
  const [isSearching, setIsSearching] = useState(false);
  const [appError, setAppError] = useState<AppError | null>(null);
  const [contextSession, setContextSession] = useState<ResultContextSession | null>(null);
  const [settingsSearchQuery, setSettingsSearchQuery] = useState("");
  const [pendingSettingsFocusId, setPendingSettingsFocusId] =
    useState<SettingsFocusTarget | null>(null);
  const [carryInSnapshot, setCarryInSnapshot] = useState<CarryInSnapshot | null>(null);
  const launcherRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const settingsSearchInputRef = useRef<HTMLInputElement | null>(null);
  const resultItemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const aiInputRef = useRef<HTMLTextAreaElement | null>(null);
  const latestSearchRequestId = useRef(0);
  const { messageListRef: aiMessageListRef, handleMessageListScroll } =
    useAiMessageAutoScroll(aiMessages, selectedAiConversationId, viewMode);
  const {
    focusSearchInput,
    openSettingsPanel,
    openSettingsTarget,
    openSearchPanel,
    closeSettingsPanel,
    focusSettingsTarget,
  } = useSettingsPanelNavigation({
    launcherRef,
    searchInputRef,
    settingsSearchInputRef,
    showSettings,
    viewMode,
    query,
    selectedIndex,
    contextSession,
    slashBoardScope,
    setViewMode,
    setShowSettings,
    setQuery,
    setSelectedIndex,
    setContextSession,
    setSlashBoardScope,
    setActiveSettingsSection,
    setActiveAiSettingsTab,
    setPendingSettingsFocusId,
    setSettingsSearchQuery,
    setActionMessage,
    clearError,
  });

  async function openSelectionMarksSettings(message = "已打开设置：划词记录") {
    setSelectionMarksOpen(true);
    void loadSelectionMarks();
    await openSettingsPanel("selection", {
      focusId: "selectionMarksSection",
      message,
    });
  }

  async function openSettingsQuickTarget(target: SettingsQuickTarget) {
    if (target.section === "selection" && target.focusId === "selectionMarksSection") {
      setSettingsSearchQuery("");
      await openSelectionMarksSettings(`已打开设置：${target.label}`);
      return;
    }

    await openSettingsTarget(target);
  }
  const {
    loadAiConversations,
    loadAiData,
    reloadSettings,
  } = useAppDataLoader({
    selectedAiAssistantId,
    selectedAiProviderId,
    setShortcutStatus,
    setAiShortcutStatus,
    setAiShortcutInput,
    setStorageStatus,
    setIconCacheStatus,
    setStoredShortcut,
    setShortcutInput,
    setSelectionTriggerMode,
    setSelectionEnabled,
    setSelectionMarkLimit,
    setSelectionMarkLimitInput,
    setDoubleAltEnabled,
    setStartupEnabled,
    setLanguageOption,
    setAppVersion,
    setIncludePrereleaseUpdates,
    setLastUpdateCheckAt,
    setDismissedUpdateTag,
    setAiModelProfiles,
    setAiProviders,
    setAiProviderModels,
    setAiAssistants,
    setAiSelectionActions,
    setSelectedAiProviderId,
    setAiProviderDraft,
    setSelectedAiAssistantId,
    setAiAssistantDraft,
    setAiConversations,
    setSelectedAiConversationId,
    setAiMessages,
    setCustomAiPromptTemplates,
    setSearchSources,
    setSearchWeights,
    setSmartRankingEnabled,
    setSavedPasswordOptions,
    setPasswordOptions,
    setToolMenuAlias,
    setSavedToolMenuAlias,
    setSlashBoardScopeSettings,
    setEverythingSearchOptions,
    setEverythingExePath,
    setFileEditorPath,
    setFolderEditorPath,
    setCustomCommands,
    setPhrases,
    setWebSearchTemplates,
    setExclusionRules,
    setPinnedResults,
    setResultAliases,
    setEverythingStatus,
    showError,
  });
  const displayLanguage = resolveDisplayLanguage(languageOption);
  useDisplayTranslations(displayLanguage);
  const searchSourceLabels = {
    apps: displayLanguage === "en-US" ? "Apps" : "应用",
    files: displayLanguage === "en-US" ? "Files" : "文件",
    calculator: displayLanguage === "en-US" ? "Calculator" : "计算",
    system: displayLanguage === "en-US" ? "Commands" : "命令",
    ai: "AI",
    phrase: displayLanguage === "en-US" ? "Phrases" : "短语",
    webSearch: displayLanguage === "en-US" ? "Web" : "网页",
    tools: displayLanguage === "en-US" ? "Tools" : "工具",
  };

  const visibleContextActions = useMemo(() => {
    if (!contextSession) {
      return [];
    }

    const normalizedFilter = contextSession.filter.trim().toLowerCase();
    if (!normalizedFilter) {
      return contextSession.actions;
    }

    return contextSession.actions.filter(
      (action) =>
        action.title.toLowerCase().includes(normalizedFilter) ||
        action.subtitle.toLowerCase().includes(normalizedFilter),
    );
  }, [contextSession]);

  const settingsQuickMatches = useMemo(
    () => settingsTargetsForQuery(settingsSearchQuery, settingsQuickTargets, frequentSettingsTargetIds),
    [settingsSearchQuery],
  );
  const hasSettingsSearchQuery = settingsSearchQuery.trim().length > 0;
  const carryInStatus = useMemo(
    () => carryInSnapshotStatus(carryInSnapshot),
    [carryInSnapshot],
  );

  const displayResults = useMemo(() => {
    if (!contextSession && query.trim().length === 0) {
      return [];
    }

    const settingsResults = settingsLauncherResults(query, settingsQuickTargets, frequentSettingsTargetIds);

    const baseResults = settingsResults.length > 0
      ? [
          ...settingsResults,
          ...results.filter((result) => !result.id.startsWith("internal:settings")),
        ]
      : results;

    if (!contextSession) {
      return baseResults;
    }

    return visibleContextActions.map((action) =>
      contextActionResult(contextSession.result, action),
    );
  }, [contextSession, query, results, visibleContextActions]);

  const selectedDisplayResult = useMemo(
    () => displayResults[Math.min(selectedIndex, Math.max(displayResults.length - 1, 0))],
    [displayResults, selectedIndex],
  );
  const slashBoardActive =
    viewMode === "launcher" &&
    !showSettings &&
    !contextSession &&
    isSlashBoardAliasQuery(query, toolMenuAlias);
  const visibleSlashBoardScopes = useMemo(
    () => slashBoardScopesFromSettings(slashBoardScopeSettings, slashBoardScopes),
    [slashBoardScopeSettings],
  );
  const activeSlashBoardScope =
    visibleSlashBoardScopes.find((scope) => scope.id === slashBoardScope) ??
    visibleSlashBoardScopes[0] ??
    slashBoardScopes[0];
  const selectedSlashBoardResult = useMemo(
    () => slashBoardResults[Math.min(selectedIndex, Math.max(slashBoardResults.length - 1, 0))],
    [selectedIndex, slashBoardResults],
  );
  const {
    todoDraft,
    setTodoDraft,
    openTodoDraftFromQuery,
    cancelTodoDraft,
    saveTodoDraft,
    completeTodoResult,
    snoozeTodoResult,
    editTodoReminderTime,
    editTodoText,
    deleteTodoResult,
  } = useTodoActions({
    query,
    toolMenuAlias,
    invokeSearchWithRecents,
    setQuery,
    setSearchResults,
    setSelectedIndex,
    setContextSession,
    setActionMessage,
    showError,
    clearError,
    focusSearchInput,
  });
  useMainWindowAutoResize({
    launcherRef,
    launcherOpenRevision,
    appError,
    contentLayoutKey: todoDraft
      ? `todo:${todoDraft.preset}:${todoDraft.notice ?? ""}:${todoDraft.saving}`
      : "",
    resultCount: displayResults.length,
    query,
    showSettings,
    slashBoardActive,
    slashBoardResultCount: slashBoardResults.length,
    slashBoardScope,
    visibleSlashBoardScopeCount: visibleSlashBoardScopes.length,
    viewMode,
  });
  const visibleResultCount = slashBoardActive ? slashBoardResults.length : displayResults.length;
  const resultEmptyMessage = todoListEmptyMessage(query, toolMenuAlias) ?? "没有结果";
  const selectedAiAssistant =
    aiAssistants.find((assistant) => assistant.id === selectedAiAssistantId) ?? aiAssistants[0];
  const selectedAiConversation =
    aiConversations.find((conversation) => conversation.id === selectedAiConversationId) ?? null;
  const selectedAiProvider = selectedAiProviderId
    ? aiProviders.find((provider) => provider.id === selectedAiProviderId) ?? null
    : null;
  const selectedAiProviderModels = selectedAiProvider
    ? aiProviderModels.filter((model) => model.providerId === selectedAiProvider.id)
    : [];
  const filteredAiProviderModels = selectedAiProviderModels.filter((model) =>
    model.modelName.toLowerCase().includes(aiModelSearch.trim().toLowerCase()),
  );
  const enabledAiProviderModels = aiProviderModels.filter((model) => {
    const provider = aiProviders.find((item) => item.id === model.providerId);
    return model.enabled && provider?.enabled;
  });
  const enabledAiModelBindings = enabledAiProviderModels.map((model) => {
    const provider = aiProviders.find((item) => item.id === model.providerId);
    return {
      value: modelBindingValue(model.providerId, model.modelName),
      label: `${provider?.name ?? "未知供应商"} / ${model.modelName}`,
      provider,
      model,
    };
  });
  const selectedAssistantModelBinding = profileIdToModelBindingValue(
    aiAssistantDraft.modelProfileId,
    aiModelProfiles,
    aiProviders,
    enabledAiProviderModels,
  );
  const aiProviderNameSuggestion = aiProviderNameSuggestionForBaseUrl(
    aiProviderDraft.baseUrl,
    aiProviderTemplates,
  );
  const aiProviderDraftName =
    aiProviderDraft.name.trim() ||
    inferProviderName(aiProviderDraft.baseUrl) ||
    "OpenAI 兼容接口";
  const aiProviderDraftBaseUrl = aiProviderDraft.baseUrl.trim();
  const aiProviderDraftApiKey = aiProviderDraft.apiKey.trim();
  const aiProviderHasBaseUrl = aiProviderDraftBaseUrl.length > 0;
  const aiProviderHasApiKey = aiProviderDraftApiKey.length > 0;
  const selectedAiProviderMatchesDraft = Boolean(
    selectedAiProvider &&
      selectedAiProvider.name === aiProviderDraftName &&
      selectedAiProvider.baseUrl === aiProviderDraftBaseUrl &&
      selectedAiProvider.apiKey === aiProviderDraftApiKey,
  );
  const aiProviderDraftHasContent = Boolean(
    aiProviderDraft.name.trim() || aiProviderDraftBaseUrl || aiProviderDraftApiKey,
  );
  const aiProviderDraftChanged = selectedAiProvider
    ? !selectedAiProviderMatchesDraft
    : aiProviderDraftHasContent;
  const aiProviderDraftStatus = selectedAiProvider
    ? aiProviderDraftChanged
      ? "已修改，Enter 保存并测试，Esc 放弃"
      : "正在编辑，尚未修改"
    : aiProviderDraftHasContent
      ? "未保存，Enter 保存并测试，Esc 放弃"
      : "";
  const selectedAiProviderEnabledModelCount = selectedAiProviderModels.filter(
    (model) => model.enabled,
  ).length;
  const aiProviderTested =
    selectedAiProviderMatchesDraft &&
    Boolean(selectedAiProvider && lastTestedAiProviderId === selectedAiProvider.id) &&
    !aiProviderTestError;
  const aiProviderSetupSteps: AiProviderSetupStep[] = [
    {
      id: "baseUrl",
      label: "服务地址",
      detail: aiProviderHasBaseUrl ? previewText(aiProviderDraftBaseUrl, 46) : "选择模板或粘贴 Base URL",
      state: aiProviderHasBaseUrl ? "done" : "current",
    },
    {
      id: "apiKey",
      label: "API Key",
      detail: aiProviderHasApiKey ? "已填入，保存前不会展示明文" : "粘贴或输入 API Key",
      state: !aiProviderHasBaseUrl ? "pending" : aiProviderHasApiKey ? "done" : "current",
    },
    {
      id: "test",
      label: "保存测试",
      detail: aiProviderTestError
        ? "测试失败，可复制错误"
        : aiProviderTested
          ? "连接已通过"
          : "保存供应商并拉取模型",
      state:
        !aiProviderHasBaseUrl || !aiProviderHasApiKey
          ? "pending"
          : aiProviderTestError
            ? "error"
            : aiProviderTested
              ? "done"
              : "current",
    },
    {
      id: "models",
      label: "启用模型",
      detail:
        selectedAiProviderEnabledModelCount > 0
          ? `已启用 ${selectedAiProviderEnabledModelCount} 个模型`
          : selectedAiProviderModels.length > 0
            ? "从列表勾选一个模型"
            : "获取模型或手动添加",
      state: !aiProviderTested
        ? "pending"
        : selectedAiProviderEnabledModelCount > 0
          ? "done"
          : "current",
    },
  ];
  const aiProviderSettingsRows = useMemo(
    () => [...aiProviders].sort(compareAiProvidersForSettings),
    [aiProviders],
  );
  const {
    setAiProviderOrderSavedNotice,
    saveAiProviderOrder,
    saveAiProvider,
    pasteAiApiKeyFromClipboard,
    applyAiProviderTemplate,
    pasteAiBaseUrlFromClipboard,
    applyAiProviderNameSuggestion,
    handleAiProviderFieldKeyDown,
    editAiProvider,
    newAiProviderDraft,
    deleteAiProvider,
    copyAiProviderTestError,
  } = useAiProviderActions({
    selectedAiAssistantId,
    selectedAiProvider,
    selectedAiProviderId,
    aiProviders,
    aiProviderDraft,
    aiProviderNameSuggestion,
    aiProviderSettingsRows,
    aiProviderTestError,
    setAiProviders,
    setAiProviderDraft,
    setSelectedAiProviderId,
    setAiModelSearch,
    setManualAiModelName,
    setAiProviderTestError,
    setLastTestedAiProviderId,
    loadAiData,
    invokeWithError,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const {
    fetchAiProviderModels,
    saveAndTestAiProvider,
    addManualAiProviderModel,
    toggleAiProviderModel,
    enableFirstFilteredAiProviderModel,
  } = useAiModelActions({
    selectedAiProvider,
    aiProviderDraft,
    aiProviderModels,
    filteredAiProviderModels,
    aiModelSearch,
    manualAiModelName,
    saveAiProvider,
    setIsFetchingAiModels,
    setAiProviderModels,
    setAiProviderTestError,
    setLastTestedAiProviderId,
    setManualAiModelName,
    invokeWithError,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const aiProviderSetupAction: AiProviderSetupAction =
    !aiProviderHasBaseUrl
      ? {
          label: "粘贴 Base URL",
          title: "从剪贴板填入服务地址",
          onClick: pasteAiBaseUrlFromClipboard,
        }
      : !aiProviderHasApiKey
        ? {
            label: "粘贴 API Key",
            title: "从剪贴板填入 API Key",
            onClick: pasteAiApiKeyFromClipboard,
          }
        : !aiProviderTested
          ? {
              label: isFetchingAiModels ? "测试中" : "保存并测试",
              title: "保存供应商并测试模型列表接口",
              disabled: isFetchingAiModels,
              onClick: saveAndTestAiProvider,
            }
          : selectedAiProviderEnabledModelCount > 0
            ? {
                label: "去创建助手",
                title: "切到助手设置并绑定已启用模型",
                onClick: () => setActiveAiSettingsTab("assistants"),
              }
            : selectedAiProviderModels.length > 0
              ? {
                  label: "启用首个模型",
                  title: "启用当前列表中的第一个模型",
                  onClick: () => {
                    const firstModel = selectedAiProviderModels[0];
                    if (firstModel) {
                      return toggleAiProviderModel(firstModel, true);
                    }
                    return undefined;
                  },
                }
              : {
                  label: isFetchingAiModels ? "获取中" : "获取模型",
                  title: "从当前供应商获取模型列表",
                  disabled: isFetchingAiModels,
                  onClick: fetchAiProviderModels,
                };
  const selectedChatModelBinding = selectedAiAssistant
    ? profileIdToModelBindingValue(
        selectedAiAssistant.modelProfileId,
        aiModelProfiles,
        aiProviders,
        enabledAiProviderModels,
      )
    : "";
  const selectedChatModelBindingParts = parseModelBindingValue(selectedChatModelBinding);
  const chatModelProviders = aiProviders.filter(
    (provider) =>
      provider.enabled && enabledAiProviderModels.some((model) => model.providerId === provider.id),
  );
  const aiAssistantSettingsRows = useMemo(
    () => [...aiAssistants].sort(compareAiAssistantsForSettings),
    [aiAssistants],
  );
  const {
    saveAiAssistant,
    saveCustomAiPromptTemplates,
    applyAiAssistantIconPreset,
    applyAiPromptTemplate,
    saveCurrentAiPromptAsCustomTemplate,
    clearCustomAiPromptTemplates,
    restoreAiPromptDefault,
    handleAiAssistantFieldKeyDown,
    handleAiPromptKeyDown,
    setAiAssistantOrderSavedNotice,
    saveAiAssistantOrder,
    editAiAssistant,
    deleteAiAssistant,
    newAiAssistantDraft,
  } = useAiAssistantActions({
    selectedAiAssistantId,
    selectedAssistantModelBinding,
    aiAssistants,
    aiAssistantDraft,
    aiAssistantSettingsRows,
    enabledAiModelBindings,
    customAiPromptTemplates,
    displayLanguage,
    setAiAssistants,
    setAiAssistantDraft,
    setSelectedAiAssistantId,
    setCustomAiPromptTemplates,
    setActiveAiSettingsTab,
    loadAiData,
    ensureAiModelProfileForBinding,
    invokeWithError,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const selectedChatProviderId =
    selectedChatModelBindingParts &&
    chatModelProviders.some((provider) => provider.id === selectedChatModelBindingParts.providerId)
      ? selectedChatModelBindingParts.providerId
      : chatModelProviders[0]?.id ?? "";
  const selectedChatProviderModels = enabledAiProviderModels.filter(
    (model) => model.providerId === selectedChatProviderId,
  );
  const selectedChatModelName =
    selectedChatModelBindingParts &&
    selectedChatProviderModels.some((model) => model.modelName === selectedChatModelBindingParts.modelName)
      ? selectedChatModelBindingParts.modelName
      : selectedChatProviderModels[0]?.modelName ?? "";
  const {
    selectAiAssistant,
    selectAiConversation,
    updateSelectedAiAssistantProvider,
    updateSelectedAiAssistantModel,
    startNewAiConversation,
    sendAiMessage,
    cancelAiMessage,
    deleteAiMessage,
    deleteAiConversation,
    startRenameAiConversation,
    saveAiConversationTitle,
  } = useAiChatActions({
    selectedAiAssistant,
    selectedAiAssistantId,
    selectedAiConversation,
    selectedChatModelBindingParts,
    aiAssistants,
    aiConversations,
    aiModelProfiles,
    aiProviders,
    enabledAiProviderModels,
    aiInput,
    activeAiRequestId,
    renamingAiConversationId,
    renamingAiConversationTitle,
    aiInputRef,
    setSelectedAiAssistantId,
    setAiAssistantDraft,
    setAiAssistants,
    setAiConversations,
    setSelectedAiConversationId,
    setAiMessages,
    setRenamingAiConversationId,
    setRenamingAiConversationTitle,
    setAiInput,
    setActiveAiRequestId,
    loadAiConversations,
    loadAiData,
    invokeWithError,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const editingAiAssistant = aiAssistantDraft.id
    ? aiAssistants.find((assistant) => assistant.id === aiAssistantDraft.id) ?? null
    : null;
  const editingAiAssistantDraft = editingAiAssistant
    ? assistantToDraft(editingAiAssistant)
    : null;
  const editingAiAssistantModelBinding = editingAiAssistant
    ? profileIdToModelBindingValue(
        editingAiAssistant.modelProfileId,
        aiModelProfiles,
        aiProviders,
        enabledAiProviderModels,
      )
    : "";
  const aiAssistantDraftHasContent = Boolean(
    (aiAssistantDraft.name.trim() && aiAssistantDraft.name.trim() !== "默认助手") ||
      normalizeAssistantIconId(aiAssistantDraft.icon) !== "ai" ||
      aiAssistantDraft.description.trim() ||
      aiAssistantDraft.modelProfileId.trim() ||
      aiAssistantDraft.systemPrompt.trim() ||
      !aiAssistantDraft.enabled,
  );
  const aiAssistantDraftChanged = aiAssistantDraft.id
    ? !editingAiAssistantDraft ||
      !aiAssistantDraftEqual(
        aiAssistantDraft,
        editingAiAssistantDraft,
        selectedAssistantModelBinding,
        editingAiAssistantModelBinding,
      )
    : aiAssistantDraftHasContent;
  const aiAssistantDraftStatus = aiAssistantDraft.id
    ? aiAssistantDraftChanged
      ? "已修改，Enter/Ctrl+Enter 保存，Esc 放弃"
      : "正在编辑，尚未修改"
    : aiAssistantDraftHasContent
      ? "未保存，Enter/Ctrl+Enter 保存，Esc 放弃"
      : "";
  const visibleSelectionActions = aiSelectionActions.filter(
    (action) => action.showInSelection && action.assistantEnabled,
  );
  const selectionActionRows = aiAssistants
    .map((assistant) => {
      const action = aiSelectionActions.find((item) => item.assistantId === assistant.id);
      return (
        action ?? {
          assistantId: assistant.id,
          assistantName: assistant.name,
          assistantIcon: assistant.icon,
          assistantDescription: assistant.description,
          assistantModelProfileId: assistant.modelProfileId,
          systemPrompt: assistant.systemPrompt,
          assistantEnabled: assistant.enabled,
          showInSelection: false,
          selectionLabel: assistant.name,
          sortOrder: assistant.sortOrder,
        }
      );
    })
    .sort(compareSelectionActionRows);
  const {
    draggedId: draggedAiProviderId,
    setDraggedId: setDraggedAiProviderId,
    keyboardMove: aiProviderKeyboardMove,
    moveItem: moveAiProvider,
    handlePointerDown: handleAiProviderPointerDown,
    handlePointerEnter: handleAiProviderPointerEnter,
    handleSortKeyDown: handleAiProviderSortKeyDown,
  } = useSortableList({
    items: aiProviderSettingsRows,
    getId: (provider) => provider.id,
    reindex: reindexAiProviders,
    saveItems: saveAiProviderOrder,
    onConfirm: setAiProviderOrderSavedNotice,
    setActionMessage,
    messages: {
      saved: "供应商顺序已保存",
      moving: "正在移动供应商；方向键调整，Enter 或 Space 落位，Esc 放弃",
      cancelled: "已放弃供应商排序",
    },
  });
  const {
    draggedId: draggedAiAssistantId,
    setDraggedId: setDraggedAiAssistantId,
    keyboardMove: aiAssistantKeyboardMove,
    moveItem: moveAiAssistant,
    handlePointerDown: handleAiAssistantPointerDown,
    handlePointerEnter: handleAiAssistantPointerEnter,
    handleSortKeyDown: handleAiAssistantSortKeyDown,
  } = useSortableList({
    items: aiAssistantSettingsRows,
    getId: (assistant) => assistant.id,
    reindex: reindexAiAssistants,
    saveItems: saveAiAssistantOrder,
    onConfirm: setAiAssistantOrderSavedNotice,
    setActionMessage,
    messages: {
      saved: "助手顺序已保存",
      moving: "正在移动助手；方向键调整，Enter 或 Space 落位，Esc 放弃",
      cancelled: "已放弃助手排序",
    },
  });
  const {
    draggedId: draggedSelectionActionId,
    setDraggedId: setDraggedSelectionActionId,
    keyboardMove: selectionActionKeyboardMove,
    moveItem: moveSelectionAction,
    handlePointerDown: handleSelectionActionPointerDown,
    handlePointerEnter: handleSelectionActionPointerEnter,
    handleSortKeyDown: handleSelectionActionSortKeyDown,
  } = useSortableList({
    items: selectionActionRows,
    getId: (action) => action.assistantId,
    reindex: reindexSelectionActionRows,
    saveItems: saveSelectionActionOrder,
    onConfirm: setSelectionActionOrderSavedNotice,
    setActionMessage,
    messages: {
      saved: "划词助手顺序已保存",
      moving: "正在移动划词助手；方向键调整，Enter 或 Space 落位，Esc 放弃",
      cancelled: "已放弃划词助手排序",
    },
  });
  const {
    toolAliasConflicts,
    toolAliasHasBlockingConflict,
    saveToolMenuAlias,
    saveSlashBoardScopeSettings,
    resetSlashBoardScopeSettings,
    updateSlashBoardScopeVisibility,
  } = useToolSettingsActions({
    query,
    toolMenuAlias,
    savedToolMenuAlias,
    resultAliases,
    webSearchTemplates,
    slashBoardScopeSettings,
    defaultSlashBoardScopeSettings,
    setToolMenuAlias,
    setSavedToolMenuAlias,
    setSlashBoardScopeSettings,
    invokeSearchWithRecents,
    setSearchResults,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const {
    draggedId: draggedSlashBoardScope,
    setDraggedId: setDraggedSlashBoardScope,
    keyboardMove: slashBoardKeyboardMove,
    moveItem: moveSlashBoardScope,
    handlePointerDown: handleSlashBoardScopePointerDown,
    handlePointerEnter: handleSlashBoardScopePointerEnter,
    handleSortKeyDown: handleSlashBoardScopeSortKeyDown,
  } = useSortableList<SlashBoardScopeSetting, SlashBoardScope>({
    items: slashBoardScopeSettings,
    getId: (setting) => setting.id,
    saveItems: saveSlashBoardScopeSettings,
    setActionMessage,
    messages: {
      saved: "Slash Board 菜单顺序已保存",
      moving: "正在移动 Slash Board 菜单；方向键调整，Enter 或 Space 落位，Esc 放弃",
      cancelled: "已放弃 Slash Board 排序",
    },
  });
  const { handleActionNoticeAction } = useActionNoticeActions({
    query,
    invokeSearchWithRecents,
    invokeWithError,
    openSettingsPanel,
    setActionMessage,
    clearError,
    setSearchResults,
    setSelectedIndex,
    exclusionRuleDraft,
    setExclusionRules,
    setExclusionRuleDraft,
    customCommandDraft,
    setCustomCommands,
    setCustomCommandDraft,
    phraseDraft,
    setPhrases,
    setPhraseDraft,
    setWebSearchTemplates,
    webSearchTemplateDraft,
    webSearchUrlCandidates,
    setWebSearchTemplateDraft,
    setWebSearchUrlCandidates,
    everythingExePath,
    saveEverythingExePath,
    everythingSearchOptions,
    setEverythingSearchOptions,
    fileEditorPath,
    folderEditorPath,
    saveEditorPaths,
    importPath,
    setImportPath,
    searchSources,
    setSearchSources,
    searchWeights,
    setSearchWeights,
    smartRankingEnabled,
    setSmartRankingEnabled,
    selectionEnabled,
    setSelectionEnabled,
    selectionMarkLimit,
    setSelectionMarkLimit,
    setSelectionMarkLimitInput,
    doubleAltEnabled,
    setDoubleAltEnabled,
    startupEnabled,
    setStartupEnabled,
    languageOption,
    setLanguageOption,
    includePrereleaseUpdates,
    setIncludePrereleaseUpdates,
    setUpdateCheckResult,
    dismissedUpdateTag,
    setDismissedUpdateTag,
    savedPasswordOptions,
    setSavedPasswordOptions,
    setPasswordOptions,
    shortcutStatus,
    aiShortcutStatus,
    applyShortcut,
    aiAssistantDraft,
    selectedAiAssistantId,
    setAiAssistantDraft,
    setSelectedAiAssistantId,
    aiProviderDraft,
    selectedAiProviderId,
    setAiProviderDraft,
    setSelectedAiProviderId,
    setAiModelSearch,
    setManualAiModelName,
    setAiProviderTestError,
    setLastTestedAiProviderId,
    customAiPromptTemplates,
    saveCustomAiPromptTemplates,
    toolMenuAlias,
    setToolMenuAlias,
    setSavedToolMenuAlias,
    slashBoardScopeSettings,
    saveSlashBoardScopeSettings,
    aiProviderModels,
    setAiProviderModels,
    aiModelProfiles,
    aiProviders,
    aiProviderSettingsRows,
    saveAiProviderOrder,
    aiAssistants,
    aiAssistantSettingsRows,
    setAiAssistants,
    saveAiAssistantOrder,
    aiSelectionActions,
    enabledAiProviderModels,
    selectionActionRows,
    saveSelectionAction,
    saveSelectionActionOrder,
  });
  const {
    customCommandNameConflicts,
    customCommandNameHasBlockingConflict,
    customCommandDraftChanged,
    customCommandDraftStatus,
    applyCustomCommandDraftWithUndo,
    resetCustomCommandDraft,
    saveCustomCommand,
    handleCustomCommandEditorKeyDown,
    editCustomCommand,
    deleteCustomCommand,
  } = useCustomCommandActions({
    query,
    customCommands,
    customCommandDraft,
    setCustomCommands,
    setCustomCommandDraft,
    invokeSearchWithRecents,
    invokeWithError,
    setSearchResults,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const {
    phraseTitleConflicts,
    phraseTitleHasBlockingConflict,
    phraseDraftStatus,
    phraseDraftChanged,
    savePhrase,
    createPhraseFromClipboard,
    handlePhraseEditorKeyDown,
    saveTextAsPhrase,
    editPhrase,
    deletePhrase,
    resetPhraseDraft,
  } = usePhraseActions({
    query,
    phrases,
    phraseDraft,
    setPhrases,
    setPhraseDraft,
    invokeSearchWithRecents,
    invokeWithError,
    setSearchResults,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const {
    webSearchKeywordConflicts,
    webSearchKeywordHasBlockingConflict,
    webSearchTemplateDraftStatus,
    webSearchTemplateDraftChanged,
    saveWebSearchTemplate,
    resetWebSearchTemplateDraft,
    startCustomWebSearchTemplateFromPicker,
    manageCustomWebSearchTemplatesFromPicker,
    applyWebSearchTemplatePreset,
    restoreDefaultWebSearchTemplate,
    createWebSearchTemplateFromClipboardUrl,
    applyWebSearchUrlCandidate,
    handleWebSearchTemplateKeyDown,
    editWebSearchTemplate,
    deleteWebSearchTemplate,
  } = useWebSearchTemplateActions({
    query,
    resultAliases,
    toolMenuAlias,
    webSearchTemplates,
    webSearchTemplatePresets,
    webSearchTemplateDraft,
    webSearchUrlCandidates,
    setWebSearchTemplates,
    setWebSearchTemplateDraft,
    setWebSearchUrlCandidates,
    invokeSearchWithRecents,
    invokeWithError,
    setSearchResults,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
    focusSettingsTarget,
  });
  const {
    exclusionPathCarryIn,
    exclusionRuleDraftHasContent,
    exclusionRuleDraftStatus,
    exclusionRuleDraftChanged,
    saveExclusionRule,
    resetExclusionRuleDraft,
    chooseExclusionPathPattern,
    fillExclusionFromCarryIn,
    appendExclusionWildcard,
    editExclusionRule,
    deleteExclusionRule,
  } = useExclusionRuleActions({
    query,
    exclusionRules,
    exclusionRuleDraft,
    carryInSnapshot,
    setExclusionRules,
    setExclusionRuleDraft,
    invokeSearchWithRecents,
    invokeWithError,
    setSearchResults,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const {
    searchWeightsAreDefault,
    updateSearchSource,
    updateSearchWeight,
    resetSearchWeights,
  } = useSearchSettingsActions({
    query,
    searchSources,
    searchWeights,
    setSearchSources,
    setSearchWeights,
    invokeSearchWithRecents,
    setSearchResults,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const {
    exportConfig,
    openLastExportDir,
    copyLastExportPath,
    applyImportPathWithUndo,
    chooseImportPath,
    importConfig,
  } = useBackupSettingsActions({
    query,
    importPath,
    lastExportPath,
    setImportPath,
    setLastExportPath,
    reloadSettings,
    invokeSearchWithRecents,
    invokeWithError,
    setSearchResults,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const {
    toggleIncludePrereleaseUpdates,
    checkForUpdates,
    openLatestReleasePage,
    copyUpdateDownloadUrl,
    dismissLatestUpdate,
  } = useUpdateSettingsActions({
    appVersion,
    includePrereleaseUpdates,
    updateCheckResult,
    dismissedUpdateTag,
    setAppVersion,
    setIncludePrereleaseUpdates,
    setUpdateCheckResult,
    setIsCheckingUpdates,
    setLastUpdateCheckAt,
    setDismissedUpdateTag,
    invokeWithError,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const {
    executeSelectedResult,
    startResultDrag,
    openResultContextMenu,
    executeContextAction,
    setResultPinned,
  } = useResultActions({
    query,
    toolMenuAlias,
    fileEditorPath,
    folderEditorPath,
    pinnedResults,
    resultAliases,
    actionLabels,
    settingsQuickTargets,
    contextSession,
    setQuery,
    setSelectedIndex,
    setContextSession,
    setSearchResults,
    setExclusionRules,
    setCustomCommands,
    setPinnedResults,
    setResultAliases,
    invokeSearchWithRecents,
    invokeWithError,
    openSettingsPanel,
    openSettingsTarget,
    saveEverythingExePath,
    saveEditorPaths,
    saveTextAsPhrase,
    completeTodoResult,
    snoozeTodoResult,
    editTodoReminderTime,
    editTodoText,
    deleteTodoResult,
    editMarkResult,
    deleteMarkResult,
    focusSearchInput,
    setActionMessage,
    setActionMessageWithActions,
    showError,
    clearError,
  });
  const enabledModelCountByProvider = aiProviderModels.reduce<Record<string, number>>(
    (counts, model) => {
      if (model.enabled) {
        counts[model.providerId] = (counts[model.providerId] ?? 0) + 1;
      }
      return counts;
    },
    {},
  );
  const aiProfileMissing =
    aiModelProfiles.length === 0 ||
    aiModelProfiles.every(
      (profile) => !profile.enabled || !profile.baseUrl.trim() || !profile.modelName.trim(),
    );
  const passwordLengthDraftChanged = passwordOptions.length !== savedPasswordOptions.length;
  const passwordLengthDraftStatus = passwordLengthDraftChanged
    ? "已修改，应用保存，Esc 放弃"
    : "";
  const everythingStatusGuide = everythingStatusGuideFromStatus(everythingStatus);
  const updateStatusGuide = updateStatusGuideFromResult(
    updateCheckResult,
    isCheckingUpdates,
    dismissedUpdateTag,
    lastUpdateCheckAt,
    formatDateTime,
  );

  function isEverythingAdvancedFocusTarget(focusId: SettingsFocusTarget | null | undefined) {
    return focusId === "everythingPath" || focusId === "everythingOptions";
  }

  useEffect(() => {
    if (viewMode !== "launcher" || showSettings) {
      return;
    }
    if (visibleResultCount === 0) {
      return;
    }

    resultItemRefs.current[selectedIndex]?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  }, [selectedIndex, visibleResultCount, showSettings, viewMode]);

  function showError(scope: ErrorScope, title: string, error?: unknown) {
    const message = errorMessage(error, title);
    setAppError({
      scope,
      title,
      message,
      detail: typeof error === "string" && error !== message ? error : undefined,
    });
    setActionMessage(message);
  }

  function clearError() {
    setAppError(null);
  }

  // 统一 invoke 的 try/catch + showError 样板：成功返回 fn 的结果，失败时按 scope/title
  // 弹错并返回 null。成功后的 setState / setActionMessage / clearError 仍由调用方在
  // fn 内部决定（各处语义不同），这里只收口错误处理这一层重复代码。
  async function invokeWithError<T>(
    scope: ErrorScope,
    errorTitle: string,
    fn: () => Promise<T>,
  ): Promise<T | null> {
    try {
      return await fn();
    } catch (error) {
      showError(scope, errorTitle, error);
      return null;
    }
  }

  function shortcutConflictMessage(target: ShortcutRecorderTarget, value: string): string | null {
    const normalizedValue = normalizeShortcutLabelForUi(value);
    if (!normalizedValue) {
      return null;
    }

    const otherValue = target === "launcher" ? aiShortcutInput : shortcutInput;
    const normalizedOtherValue = normalizeShortcutLabelForUi(otherValue);
    if (!normalizedOtherValue || normalizedValue !== normalizedOtherValue) {
      return null;
    }

    return target === "launcher"
      ? "主快捷键与 AI 快捷键冲突，请先修改 AI 快捷键"
      : "AI 快捷键与主快捷键冲突，请先修改主快捷键";
  }

  function conflictBadgeItems(sources: ConflictSource[]): ConflictBadgeItem[] {
    return conflictBadgeItemsFromSources(sources, {
      webSearchTemplates,
      openToolsAliasSettings: () =>
        openSettingsPanel("tools", {
          focusId: "toolAlias",
          message: "已打开设置：快捷入口 Alias",
        }),
      openWebSearchTemplate: (template) => {
        editWebSearchTemplate(template);
        return openSettingsPanel("webSearch", {
          focusId: "webSearchKeyword",
          message: `已打开设置：${template.name}`,
        });
      },
    });
  }

  async function hideLauncherWindow() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    try {
      await invoke("hide_main_window");
    } catch {
      // Browser preview has no desktop window to hide.
    }
  }

  function reserveSearchRequestId() {
    latestSearchRequestId.current += 1;
    return latestSearchRequestId.current;
  }

  function isLatestSearchRequest(requestId: number) {
    return latestSearchRequestId.current === requestId;
  }

  async function invokeSearchWithRecents(searchQuery: string, requestId = reserveSearchRequestId()) {
    if (!isLatestSearchRequest(requestId)) {
      return null;
    }

    if (searchQuery.trim().length > 0) {
      setIsSearching(true);
    }

    try {
      const response = await invoke<SearchResult[]>("search_with_recents", {
        query: searchQuery,
        requestId,
      });

      return isLatestSearchRequest(requestId) ? response : null;
    } finally {
      if (isLatestSearchRequest(requestId)) {
        setIsSearching(false);
      }
    }
  }

  function setSearchResults(nextResults: SearchResult[]) {
    setResults((current) => {
      const resultIconPaths = resultIconPathsRef.current;
      cacheResultIcons(current, resultIconPaths);
      const mergedResults = mergeResultsPreservingIcons(
        nextResults,
        current,
        resultIconPaths,
      );
      cacheResultIcons(mergedResults, resultIconPaths);
      return mergedResults;
    });
    setResultsRevision((current) => current + 1);
  }

  useSearchInputEffects({
    contextSession,
    query,
    slashBoardActive,
    slashBoardScope,
    slashBoardRevision,
    toolMenuAlias,
    visibleSlashBoardScopes,
    reserveSearchRequestId,
    isLatestSearchRequest,
    invokeSearchWithRecents,
    setSearchResults,
    setSlashBoardResults,
    setSlashBoardScope,
    setSelectedIndex,
    setIsSearching,
    setActionMessage,
    showError,
    clearError,
  });

  useEffect(() => {
    if (!showSettings || !pendingSettingsFocusId) {
      return;
    }

    const focusId = pendingSettingsFocusId;
    if (isEverythingAdvancedFocusTarget(focusId) && !everythingAdvancedOpen) {
      setEverythingAdvancedOpen(true);
      return;
    }
    focusSettingsTarget(focusId);
    setPendingSettingsFocusId(null);
  }, [
    activeAiSettingsTab,
    activeSettingsSection,
    everythingAdvancedOpen,
    pendingSettingsFocusId,
    showSettings,
  ]);

  useEffect(() => {
    if (viewMode !== "launcher" || showSettings || contextSession || todoDraft) {
      return;
    }

    if (!slashBoardActive && query.trim().length === 0) {
      setCarryInSnapshot(null);
      return;
    }

    const result = slashBoardActive ? selectedSlashBoardResult : selectedDisplayResult;
    if (!result || !isCarryInCandidate(result)) {
      return;
    }

    setCarryInSnapshot({
      result,
      query,
      capturedAt: Date.now(),
      source: slashBoardActive ? "slashBoard" : "search",
    });
  }, [
    contextSession,
    query,
    selectedDisplayResult,
    selectedSlashBoardResult,
    showSettings,
    slashBoardActive,
    todoDraft,
    viewMode,
  ]);

  useAppEventListeners({
    contextSession,
    query,
    showSettings,
    viewMode,
    resultIconPathsRef,
    setViewMode,
    setShowSettings,
    setContextSession,
    setLauncherOpenRevision,
    setSelectedIndex,
    setAiMessages,
    setActiveAiRequestId,
    setEverythingStatus,
    setIsSearching,
    setResults,
    setResultsRevision,
    loadAiData,
    focusSearchInput,
    openSettingsPanel,
    openSearchPanel,
    hideLauncherWindow,
    isLatestSearchRequest,
    setSearchResults,
    setActionMessage,
    showError,
    clearError,
  });

  async function pingBackend() {
    try {
      const response = await invoke<string>("greet", { name: "Easy Launcher" });
      setBackendMessage(response);
      clearError();
    } catch (error) {
      setBackendMessage("浏览器预览模式");
      showError("系统", "后端连接失败", error);
    }
  }

  async function ensureAiModelProfileForBinding(providerId: string, modelName: string) {
    const provider = aiProviders.find((item) => item.id === providerId);
    const model = aiProviderModels.find(
      (item) => item.providerId === providerId && item.modelName === modelName,
    );
    if (!provider || !model || !provider.enabled || !model.enabled) {
      throw new Error("请先在 AI / 供应商模型 中启用至少一个模型");
    }

    const existing = aiModelProfiles.find(
      (profile) =>
        profile.baseUrl.trim() === provider.baseUrl.trim() &&
        profile.modelName === model.modelName,
    );
    const profile = await invoke<AiModelProfile>("save_ai_model_profile", {
      input: {
        id: existing?.id ?? providerModelProfileId(provider.id, model.modelName),
        providerType: "openai_compatible",
        name: `${provider.name} / ${model.modelName}`,
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey,
        modelName: model.modelName,
        temperature: existing?.temperature ?? null,
        topP: existing?.topP ?? null,
        maxTokens: existing?.maxTokens ?? null,
        presencePenalty: existing?.presencePenalty ?? null,
        frequencyPenalty: existing?.frequencyPenalty ?? null,
        stream: existing?.stream ?? true,
        enabled: true,
        sortOrder: model.sortOrder,
      },
    });
    setAiModelProfiles((current) => [
      ...current.filter((item) => item.id !== profile.id),
      profile,
    ]);
    return profile.id;
  }

  async function toggleSelectionAction(action: AiSelectionAction, showInSelection: boolean) {
    await saveSelectionAction(
      {
        ...action,
        showInSelection,
      },
      undefined,
      action.showInSelection === showInSelection
        ? undefined
        : {
            id: "restoreSelectionActionVisibility",
            label: "撤销",
            assistantId: action.assistantId,
            showInSelection: action.showInSelection,
            expectedShowInSelection: showInSelection,
          },
    );
  }

  async function updateSelectionActionLabel(action: AiSelectionAction, selectionLabel: string) {
    await saveSelectionAction(
      {
        ...action,
        selectionLabel,
      },
      `已更新划词显示名称：${selectionLabel}`,
      action.selectionLabel === selectionLabel
        ? undefined
        : {
            id: "restoreSelectionActionLabel",
            label: "撤销",
            assistantId: action.assistantId,
            selectionLabel: action.selectionLabel,
            expectedSelectionLabel: selectionLabel,
          },
    );
  }

  async function saveSelectionAction(
    action: AiSelectionAction,
    successMessage?: string,
    undoAction?: ActionNoticeAction,
  ) {
    await invokeWithError("划词", "划词设置保存失败", async () => {
      const updated = await invoke<AiSelectionAction>("save_ai_selection_action", {
        input: {
          assistantId: action.assistantId,
          showInSelection: action.showInSelection,
          selectionLabel: action.selectionLabel,
          sortOrder: action.sortOrder,
        },
      });
      setAiSelectionActions((current) => mergeSelectionActions(current, [updated]));
      const message =
        successMessage ??
          (updated.showInSelection
            ? `已显示划词动作：${action.selectionLabel}`
            : `已隐藏划词动作：${action.selectionLabel}`);
      if (undoAction) {
        setActionMessageWithActions(message, [undoAction]);
      } else {
        setActionMessage(message);
      }
      clearError();
    });
  }

  function setSelectionActionOrderSavedNotice(
    successMessage: string,
    previousRows: AiSelectionAction[],
    nextRows: AiSelectionAction[],
    undo = true,
  ) {
    createOrderSavedNotice(
      {
        successMessage,
        previousItems: previousRows,
        nextItems: nextRows,
        getId: (row) => row.assistantId,
        undoActionId: "restoreSelectionActionOrder",
        undo,
      },
      { setActionMessage, setActionMessageWithActions },
    );
  }

  async function saveSelectionActionOrder(
    nextRows: AiSelectionAction[],
    successMessage = "划词助手顺序已保存",
    options: { undo?: boolean } = {},
  ) {
    const previousRows = selectionActionRows;
    const changedRows = nextRows.filter((row) => {
      const currentRow = previousRows.find((item) => item.assistantId === row.assistantId);
      return !currentRow || currentRow.sortOrder !== row.sortOrder;
    });
    if (changedRows.length === 0) {
      setSelectionActionOrderSavedNotice(
        successMessage,
        previousRows,
        nextRows,
        options.undo !== false,
      );
      clearError();
      return;
    }

    await invokeWithError("划词", "划词助手排序保存失败", async () => {
      const updatedRows: AiSelectionAction[] = [];
      for (const row of changedRows) {
        updatedRows.push(
          await invoke<AiSelectionAction>("save_ai_selection_action", {
            input: {
              assistantId: row.assistantId,
              showInSelection: row.showInSelection,
              selectionLabel: row.selectionLabel,
              sortOrder: row.sortOrder,
            },
          }),
        );
      }
      setAiSelectionActions((current) => mergeSelectionActions(current, updatedRows));
      setSelectionActionOrderSavedNotice(
        successMessage,
        previousRows,
        nextRows,
        options.undo !== false,
      );
      clearError();
    });
  }

  async function applyShortcut(
    target: ShortcutRecorderTarget,
    shortcut: string,
    successMessage: string,
    undoAction?: ActionNoticeAction,
  ) {
    const conflictMessage = shortcutConflictMessage(target, shortcut);
    if (conflictMessage) {
      showError("快捷键", conflictMessage);
      return;
    }

    await invokeWithError("快捷键", `${shortcutTargetLabel(target)}更新失败`, async () => {
      const status = await invoke<ShortcutStatus>(
        target === "launcher" ? "set_launcher_shortcut" : "set_ai_shortcut",
        { shortcut },
      );
      if (target === "launcher") {
        setShortcutStatus(status);
        setStoredShortcut(status.shortcut);
        setShortcutInput(status.shortcut);
      } else {
        setAiShortcutStatus(status);
        setAiShortcutInput(status.shortcut);
      }
      if (undoAction) {
        setActionMessageWithActions(successMessage, [undoAction]);
      } else {
        setActionMessage(successMessage);
      }
      clearError();
    });
  }

  async function restoreDefaultShortcut(target: ShortcutRecorderTarget) {
    const defaultShortcut = defaultShortcutForTarget(target);
    const previousShortcut = shortcutValueForTarget(target, shortcutStatus.shortcut, aiShortcutStatus.shortcut);
    const label = shortcutTargetLabel(target);
    if (
      normalizeShortcutLabelForUi(previousShortcut) ===
      normalizeShortcutLabelForUi(defaultShortcut)
    ) {
      if (target === "launcher") {
        setShortcutInput(defaultShortcut);
      } else {
        setAiShortcutInput(defaultShortcut);
      }
      setActionMessage(`${label}已是默认值`);
      return;
    }

    await applyShortcut(target, defaultShortcut, `${label}已恢复默认`, {
      id: "restoreShortcut",
      label: "撤销",
      target,
      shortcut: previousShortcut,
      expectedShortcut: defaultShortcut,
    });
  }

  async function saveAiShortcut() {
    await applyShortcut("ai", aiShortcutInput, "AI 快捷键已更新");
  }

  async function saveLauncherShortcut() {
    await applyShortcut("launcher", shortcutInput, "主快捷键已更新");
  }

  async function saveEditorPaths(
    nextFileEditorPath = fileEditorPath,
    nextFolderEditorPath = folderEditorPath,
  ) {
    const previousFileEditorPath = fileEditorPath;
    const previousFolderEditorPath = folderEditorPath;
    const normalizedFileEditorPath = nextFileEditorPath.trim();
    const normalizedFolderEditorPath = nextFolderEditorPath.trim();

    await invokeWithError("配置", "编辑器路径保存失败", async () => {
      await invoke("set_setting", {
        key: "file.editor.path",
        value: normalizedFileEditorPath,
      });
      await invoke("set_setting", {
        key: "folder.editor.path",
        value: normalizedFolderEditorPath,
      });
      setFileEditorPath(normalizedFileEditorPath);
      setFolderEditorPath(normalizedFolderEditorPath);
      if (
        normalizedFileEditorPath !== previousFileEditorPath ||
        normalizedFolderEditorPath !== previousFolderEditorPath
      ) {
        setActionMessageWithActions("编辑器路径已保存", [
          {
            id: "restoreEditorPaths",
            label: "撤销",
            filePath: previousFileEditorPath,
            folderPath: previousFolderEditorPath,
            expectedFilePath: normalizedFileEditorPath,
            expectedFolderPath: normalizedFolderEditorPath,
          },
        ]);
      } else {
        setActionMessage("编辑器路径已保存");
      }
      clearError();
    });
  }

  async function chooseEditorPath(kind: "file" | "folder") {
    try {
      const selected = await open({
        title: kind === "file" ? "选择文件编辑器" : "选择目录编辑器",
        multiple: false,
        directory: false,
        filters: [
          { name: "可执行文件", extensions: ["exe"] },
          { name: "所有文件", extensions: ["*"] },
        ],
      });
      if (!selected || Array.isArray(selected)) {
        return;
      }

      if (kind === "file") {
        await saveEditorPaths(selected, folderEditorPath);
      } else {
        await saveEditorPaths(fileEditorPath, selected);
      }
    } catch (error) {
      showError("配置", kind === "file" ? "选择文件编辑器失败" : "选择目录编辑器失败", error);
    }
  }

  async function clearEditorPath(kind: "file" | "folder") {
    if (kind === "file") {
      await saveEditorPaths("", folderEditorPath);
    } else {
      await saveEditorPaths(fileEditorPath, "");
    }
  }

  async function chooseCustomCommandTarget(mode: "file" | "directory" | "program") {
    try {
      const selected = await open({
        title:
          mode === "program"
            ? "选择程序"
            : mode === "directory"
              ? "选择目录"
              : "选择文件",
        multiple: false,
        directory: mode === "directory",
        filters:
          mode === "directory"
            ? undefined
            : mode === "program"
              ? [{ name: "可执行文件", extensions: ["exe"] }]
              : [{ name: "所有文件", extensions: ["*"] }],
      });
      if (!selected || Array.isArray(selected)) {
        return;
      }

      applyCustomCommandDraftWithUndo(
        {
          ...customCommandDraft,
          commandType: mode === "program" ? "program" : "file",
          name: customCommandDraft.name.trim() || fileNameFromPath(selected),
          target: selected,
        },
        mode === "program"
          ? "自定义命令程序已填入"
          : mode === "directory"
            ? "自定义命令目录已填入"
            : "自定义命令文件已填入",
      );
    } catch (error) {
      showError("配置", "选择自定义命令目标失败", error);
    }
  }

  async function pasteCustomCommandUrlFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      const candidate = firstClipboardToken(text);
      if (!candidate || !isUrlLike(candidate)) {
        showError("配置", "剪贴板内容不是可用 URL");
        return;
      }

      applyCustomCommandDraftWithUndo(
        {
          ...customCommandDraft,
          commandType: "url",
          name: customCommandDraft.name.trim() || commandNameFromUrl(candidate),
          target: candidate,
        },
        `URL 已从剪贴板填入：${previewText(candidate, 60)}`,
      );
    } catch (error) {
      showError("配置", "剪贴板读取失败", error);
    }
  }

  function applyCustomCommandTargetCandidate(
    target: string,
    source?: DroppedPathCandidate,
    options: { showUnchangedMessage?: boolean } = {},
  ) {
    const trimmedTarget = target.trim();
    const nextDraft: CustomCommandDraft = {
      ...customCommandDraft,
      commandType: trimmedTarget
        ? customCommandTypeFromCandidate(trimmedTarget, source?.kind)
        : customCommandDraft.commandType,
      name:
        customCommandDraft.name.trim() ||
        source?.title ||
        (trimmedTarget ? fileNameFromPath(trimmedTarget) : ""),
      target: trimmedTarget,
    };
    applyCustomCommandDraftWithUndo(
      nextDraft,
      source?.title
        ? `自定义命令目标已带入：${source.title}`
        : trimmedTarget
          ? "自定义命令目标已填入"
          : "自定义命令目标已清空",
      options,
    );
  }

  function customCommandTargetActions(): PathInputAction[] {
    if (customCommandDraft.commandType === "url") {
      return [
        {
          id: "pasteUrl",
          label: "粘贴 URL",
          onClick: pasteCustomCommandUrlFromClipboard,
        },
      ];
    }

    if (customCommandDraft.commandType === "program") {
      return [
        {
          id: "chooseProgram",
          label: "选择程序",
          onClick: () => chooseCustomCommandTarget("program"),
        },
      ];
    }

    return [
      {
        id: "chooseFile",
        label: "选择文件",
        onClick: () => chooseCustomCommandTarget("file"),
      },
      {
        id: "chooseDirectory",
        label: "选择目录",
        onClick: () => chooseCustomCommandTarget("directory"),
      },
    ];
  }

  async function updateSelectionTriggerMode(mode: SelectionTriggerMode) {
    await invokeWithError("划词", "划词触发模式更新失败", async () => {
      await invoke("set_setting", {
        key: "selection.trigger.mode",
        value: mode,
      });
      setSelectionTriggerMode(mode);
      setActionMessage("Ctrl+鼠标划词已开启");
      clearError();
    });
  }

  async function toggleSelectionEnabled() {
    const previousEnabled = selectionEnabled;
    const nextEnabled = !selectionEnabled;
    await invokeWithError("划词", "划词功能开关保存失败", async () => {
      await invoke("set_setting", {
        key: "selection.enabled",
        value: String(nextEnabled),
      });
      setSelectionEnabled(nextEnabled);
      setActionMessageWithActions(nextEnabled ? "划词功能已开启" : "划词功能已关闭", [
        {
          id: "restoreSelectionEnabled",
          label: "撤销",
          enabled: previousEnabled,
          expectedEnabled: nextEnabled,
        },
      ]);
      clearError();
    });
  }

  async function toggleDoubleAlt() {
    const previousEnabled = doubleAltEnabled;
    const nextEnabled = !doubleAltEnabled;
    await invokeWithError("快捷键", "双击 Alt 设置失败", async () => {
      await invoke("set_setting", {
        key: "launcher.double_alt.enabled",
        value: String(nextEnabled),
      });
      setDoubleAltEnabled(nextEnabled);
      setActionMessageWithActions(nextEnabled ? "双击 Alt 唤起已开启" : "双击 Alt 唤起已关闭", [
        {
          id: "restoreDoubleAltEnabled",
          label: "撤销",
          enabled: previousEnabled,
          expectedEnabled: nextEnabled,
        },
      ]);
      clearError();
    });
  }

  async function updateSmartRankingEnabled(value: boolean) {
    const previousValue = smartRankingEnabled;
    setSmartRankingEnabled(value);

    try {
      await invoke("set_setting", {
        key: "search.smart_ranking.enabled",
        value: value ? "true" : "false",
      });
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      if (previousValue === value) {
        setActionMessage(value ? "智能排序已开启" : "智能排序已关闭");
      } else {
        setActionMessageWithActions(value ? "智能排序已开启" : "智能排序已关闭", [
          {
            id: "restoreSmartRankingEnabled",
            label: "撤销",
            enabled: previousValue,
            expectedEnabled: value,
          },
        ]);
      }
      clearError();
    } catch (error) {
      setSmartRankingEnabled(previousValue);
      showError("配置", "智能排序设置保存失败", error);
    }
  }

  async function clearRankingData(kind: "recent" | "query" | "all") {
    const label =
      kind === "recent" ? "最近使用记录" : kind === "query" ? "查询词学习记录" : "全部学习数据";
    if (!window.confirm(`清空${label}？\n\n固定结果和 alias 会保留。`)) {
      return;
    }

    const command =
      kind === "recent"
        ? "clear_recent_items"
        : kind === "query"
          ? "clear_query_selection_stats"
          : "clear_ranking_learning";

    await invokeWithError("配置", `${label}清空失败`, async () => {
      const cleared = await invoke<number>(command);
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      setActionMessage(`已清空${label}：${cleared} 条`);
      clearError();
    });
  }

  async function clearSelectionMarks() {
    if (!window.confirm("清空划词记录？\n\n这些临时记录不会进入配置导出，清空后无法恢复。")) {
      return;
    }

    await invokeWithError("配置", "划词记录清空失败", async () => {
      const cleared = await invoke<number>("clear_selection_marks");
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      setActionMessage(`已清空划词记录：${cleared} 条`);
      clearError();
    });
  }

  async function saveSelectionMarkLimit() {
    const previousLimit = selectionMarkLimit;
    const nextLimit = integerFromInput(selectionMarkLimitInput, selectionMarkLimit);
    if (nextLimit < SELECTION_MARK_LIMIT_MIN || nextLimit > SELECTION_MARK_LIMIT_MAX) {
      showError(
        "配置",
        `划词记录上限必须在 ${SELECTION_MARK_LIMIT_MIN} 到 ${SELECTION_MARK_LIMIT_MAX} 之间`,
      );
      return;
    }

    try {
      const marks = await invoke<SelectionMark[]>("list_selection_marks");
      if (
        nextLimit < marks.length &&
        !window.confirm(
          `当前有 ${marks.length} 条划词记录，上限改为 ${nextLimit} 后会立即删除 ${marks.length - nextLimit} 条最久未使用记录。\n\n是否继续？`,
        )
      ) {
        setSelectionMarkLimitInput(String(selectionMarkLimit));
        return;
      }

      const pruned = await invoke<number>("set_selection_mark_limit", {
        limit: nextLimit,
      });
      setSelectionMarkLimit(nextLimit);
      setSelectionMarkLimitInput(String(nextLimit));
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      if (pruned > 0 || previousLimit === nextLimit) {
        setActionMessage(
          pruned > 0
            ? `已保存划词记录上限：${nextLimit}，已裁剪 ${pruned} 条`
            : `已保存划词记录上限：${nextLimit}`,
        );
      } else {
        setActionMessageWithActions(`已保存划词记录上限：${nextLimit}`, [
          {
            id: "restoreSelectionMarkLimit",
            label: "撤销",
            limit: previousLimit,
            expectedLimit: nextLimit,
          },
        ]);
      }
      clearError();
    } catch (error) {
      showError("配置", "划词记录上限保存失败", error);
    }
  }

  async function clearCompletedTodos() {
    if (!window.confirm("清空已完成待办？\n\n未完成的提醒会保留。")) {
      return;
    }

    await invokeWithError("配置", "已完成待办清空失败", async () => {
      const cleared = await invoke<number>("clear_completed_todos");
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      setActionMessage(`已清空已完成待办：${cleared} 条`);
      clearError();
    });
  }

  async function loadSelectionMarks() {
    await invokeWithError("划词", "划词记录加载失败", async () => {
      const marks = await invoke<SelectionMark[]>("list_selection_marks");
      setSelectionMarks(marks);
      setActionMessage(`已加载 ${marks.length} 条划词记录`);
      clearError();
    });
  }

  async function editSelectionMark(mark: SelectionMark) {
    const newText = window.prompt("编辑划词记录内容：", mark.text);
    if (newText === null || newText.trim() === mark.text.trim()) {
      return;
    }

    if (newText.trim().length === 0) {
      showError("划词", "划词记录内容不能为空");
      return;
    }

    await invokeWithError("划词", "划词记录更新失败", async () => {
      await invoke<SelectionMark>("update_selection_mark", {
        input: {
          id: mark.id,
          text: newText.trim(),
        },
      });
      await loadSelectionMarks();
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      setSlashBoardRevision((current) => current + 1);
      setActionMessage("已更新划词记录");
      clearError();
    });
  }

  async function deleteSelectionMark(mark: SelectionMark) {
    if (!window.confirm(`删除划词记录？\n\n${mark.text.slice(0, 100)}${mark.text.length > 100 ? "..." : ""}`)) {
      return;
    }

    await invokeWithError("划词", "划词记录删除失败", async () => {
      await invoke<boolean>("delete_selection_mark", { id: mark.id });
      await loadSelectionMarks();
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      setSlashBoardRevision((current) => current + 1);
      setActionMessage("已删除划词记录");
      clearError();
    });
  }

  async function editMarkResult(result: SearchResult) {
    const markId = result.id;
    const newText = window.prompt("编辑划词记录内容：", result.subtitle);
    if (newText === null || newText.trim() === result.subtitle.trim()) {
      return;
    }

    if (newText.trim().length === 0) {
      showError("划词", "划词记录内容不能为空");
      return;
    }

    await invokeWithError("划词", "划词记录更新失败", async () => {
      await invoke<SelectionMark>("update_selection_mark", {
        input: {
          id: markId,
          text: newText.trim(),
        },
      });
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      setSlashBoardRevision((current) => current + 1);
      setActionMessage("已更新划词记录");
      clearError();
    });
  }

  async function deleteMarkResult(result: SearchResult) {
    const markId = result.id;
    if (!window.confirm(`删除划词记录？\n\n${result.subtitle.slice(0, 100)}${result.subtitle.length > 100 ? "..." : ""}`)) {
      return;
    }

    await invokeWithError("划词", "划词记录删除失败", async () => {
      await invoke<boolean>("delete_selection_mark", { id: markId });
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      setSlashBoardRevision((current) => current + 1);
      setActionMessage("已删除划词记录");
      clearError();
    });
  }

  async function refreshIconCacheStatus() {
    await invokeWithError("配置", "图标缓存状态读取失败", async () => {
      const status = await invoke<IconCacheStatus>("icon_cache_status");
      setIconCacheStatus(status);
      setActionMessage(`图标缓存：${status.fileCount} 个文件`);
      clearError();
    });
  }

  async function clearIconCache() {
    if (!window.confirm("清空图标缓存？\n\n下次搜索会按需重新生成本地图标。")) {
      return;
    }

    await invokeWithError("配置", "图标缓存清空失败", async () => {
      const result = await invoke<IconCacheClearResult>("clear_icon_cache");
      setIconCacheStatus(result.status);
      resultIconPathsRef.current.clear();
      setResults((current) =>
        current.map((item) => (item.iconPath ? { ...item, iconPath: null } : item)),
      );
      setActionMessage(`已清空图标缓存：${result.clearedCount} 个文件`);
      clearError();
    });
  }

  async function updatePasswordOptions(nextOptions: PasswordOptions) {
    const previousOptions = passwordOptions;
    const previousSavedOptions = savedPasswordOptions;
    setPasswordOptions(nextOptions);

    try {
      const savedOptions = await invoke<PasswordOptions>("set_password_options", {
        options: nextOptions,
      });
      setSavedPasswordOptions(savedOptions);
      setPasswordOptions(savedOptions);
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      if (passwordOptionsEqual(previousSavedOptions, savedOptions)) {
        setActionMessage("工具设置已保存");
      } else {
        setActionMessageWithActions("工具设置已保存", [
          {
            id: "restorePasswordOptions",
            label: "撤销",
            options: previousSavedOptions,
            expectedOptions: savedOptions,
          },
        ]);
      }
      clearError();
    } catch (error) {
      setSavedPasswordOptions(previousSavedOptions);
      setPasswordOptions(previousOptions);
      showError("配置", "工具设置保存失败", error);
    }
  }

  async function updatePasswordCharset<K extends keyof Omit<PasswordOptions, "length">>(
    key: K,
    value: PasswordOptions[K],
  ) {
    const draftLength = passwordOptions.length;
    const savedOptionsBeforeUpdate = savedPasswordOptions;
    const nextOptions = {
      ...savedOptionsBeforeUpdate,
      [key]: value,
    };

    setPasswordOptions((current) => ({
      ...current,
      [key]: value,
    }));

    try {
      const savedOptions = await invoke<PasswordOptions>("set_password_options", {
        options: nextOptions,
      });
      setSavedPasswordOptions(savedOptions);
      setPasswordOptions((current) => ({
        ...savedOptions,
        length: current.length === draftLength ? draftLength : current.length,
      }));
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      if (passwordOptionsEqual(savedOptionsBeforeUpdate, savedOptions)) {
        setActionMessage("工具设置已保存");
      } else {
        setActionMessageWithActions("工具设置已保存", [
          {
            id: "restorePasswordOptions",
            label: "撤销",
            options: savedOptionsBeforeUpdate,
            expectedOptions: savedOptions,
          },
        ]);
      }
      clearError();
    } catch (error) {
      setSavedPasswordOptions(savedOptionsBeforeUpdate);
      setPasswordOptions((current) => ({
        ...current,
        [key]: savedOptionsBeforeUpdate[key],
      }));
      showError("配置", "工具设置保存失败", error);
    }
  }

  async function updateEverythingSearchOption(
    key: keyof EverythingSearchOptions,
    value: boolean,
  ) {
    const previousOptions = everythingSearchOptions;
    const nextOptions = { ...everythingSearchOptions, [key]: value };
    setEverythingSearchOptions(nextOptions);

    try {
      await invoke("set_everything_search_options", {
        options: nextOptions,
      });
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      if (everythingSearchOptionsEqual(previousOptions, nextOptions)) {
        setActionMessage("Everything 搜索选项已保存");
      } else {
        setActionMessageWithActions("Everything 搜索选项已保存", [
          {
            id: "restoreEverythingSearchOptions",
            label: "撤销",
            options: previousOptions,
            expectedOptions: nextOptions,
          },
        ]);
      }
      clearError();
    } catch (error) {
      setEverythingSearchOptions(previousOptions);
      showError("配置", "Everything 搜索选项保存失败", error);
    }
  }

  async function saveEverythingExePath(nextPath: string) {
    const previousPath = everythingExePath;
    const normalizedPath = nextPath.trim();
    setEverythingExePath(normalizedPath);

    try {
      const status = await invoke<EverythingStatus>("set_everything_exe_path", {
        path: normalizedPath,
      });
      setEverythingStatus(status);
      if (normalizedPath !== previousPath) {
        setActionMessageWithActions(
          normalizedPath ? "Everything 路径已保存" : "Everything 路径已恢复自动检测",
          [
            {
              id: "restoreEverythingPath",
              label: "撤销",
              path: previousPath,
              expectedPath: normalizedPath,
            },
          ],
        );
      } else {
        setActionMessage(
          normalizedPath ? "Everything 路径已保存" : "Everything 路径已恢复自动检测",
        );
      }
      clearError();
    } catch (error) {
      setEverythingExePath(previousPath);
      showError("Everything", "Everything 路径保存失败", error);
    }
  }

  async function chooseEverythingExePath() {
    try {
      const selected = await open({
        title: "选择 Everything.exe",
        multiple: false,
        directory: false,
        filters: [{ name: "Everything", extensions: ["exe"] }],
      });
      if (!selected || Array.isArray(selected)) {
        return;
      }
      await saveEverythingExePath(selected);
    } catch (error) {
      showError("Everything", "选择 Everything 路径失败", error);
    }
  }

  async function clearEverythingExePath() {
    await saveEverythingExePath("");
  }

  async function toggleStartup() {
    const previousEnabled = startupEnabled;
    const nextEnabled = !startupEnabled;

    try {
      await invoke("set_startup_enabled", {
        enabled: nextEnabled,
      });
      setStartupEnabled(nextEnabled);
      setActionMessageWithActions(nextEnabled ? "开机自启动已开启" : "开机自启动已关闭", [
        {
          id: "restoreStartupEnabled",
          label: "撤销",
          enabled: previousEnabled,
          expectedEnabled: nextEnabled,
        },
      ]);
      clearError();
    } catch (error) {
      showError("系统", "开机自启动设置失败", error);
    }
  }

  async function updateLanguageOption(option: LanguageOption) {
    const previousOption = languageOption;
    setLanguageOption(option);

    try {
      await invoke("set_setting", {
        key: "ui.language",
        value: option,
      });
      const message =
        option === "system"
          ? "语言已设置为跟随系统"
          : option === "zh-CN"
            ? "语言已切换为中文"
            : "Language switched to English";
      if (previousOption === option) {
        setActionMessage(message);
      } else {
        setActionMessageWithActions(message, [
          {
            id: "restoreLanguageOption",
            label: "撤销",
            option: previousOption,
            expectedOption: option,
          },
        ]);
      }
      clearError();
    } catch (error) {
      setLanguageOption(previousOption);
      showError("配置", "语言设置保存失败", error);
    }
  }

  async function openEverythingDownload() {
    await invokeWithError("Everything", "打开 Everything 下载页失败", async () => {
      await invoke("open_everything_download");
      setActionMessage("已打开 Everything 下载页");
      clearError();
    });
  }

  async function refreshEverythingStatus() {
    try {
      const status = await invoke<EverythingStatus>("everything_status");
      setEverythingStatus(status);
      setActionMessage(status.message);
      clearError();
    } catch (error) {
      showError("Everything", "Everything 状态读取失败", error);
    }
  }

  function showEverythingHttpGuide() {
    setViewMode("launcher");
    setActionMessage("Everything 设置路径：工具 > 选项 > HTTP 服务器");
  }

  async function captureSelectionManually() {
    try {
      await invoke("show_selection_assistant");
      setActionMessage("已打开划词小对话框");
      clearError();
    } catch (error) {
      showError("划词", "浏览器预览模式无法读取选中文本", error);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    handleSearchNavigationKeyDown(event);
  }

  function handleSearchNavigationKeyDown(
    event: React.KeyboardEvent<HTMLInputElement | HTMLDivElement>,
  ) {
    const clearQuery = () => {
      setQuery("");
      setActionMessage("已清空");
    };

    if (
      handleSlashBoardNavigation(event, {
        active: slashBoardActive,
        visibleScopes: visibleSlashBoardScopes,
        resultCount: slashBoardResults.length,
        selectedResult: selectedSlashBoardResult,
        setScope: setSlashBoardScope,
        setSelectedIndex,
        clearQuery,
        openResultContextMenu,
        executeSelectedResult,
      })
    ) {
      return;
    }

    if (
      handleContextNavigation(event, {
        session: contextSession,
        actions: visibleContextActions,
        selectedIndex,
        setSelectedIndex,
        closeContext: () => {
          setContextSession(null);
          setSelectedIndex(0);
          setActionMessage("已返回搜索结果");
          focusSearchInput();
        },
        executeContextAction,
      })
    ) {
      return;
    }

    if (
      handleTodoDraftNavigation(event, {
        draft: todoDraft,
        saveDraft: saveTodoDraft,
        cancelDraft: cancelTodoDraft,
      })
    ) {
      return;
    }

    handleResultNavigation(event, {
      query,
      resultCount: displayResults.length,
      selectedResult: selectedDisplayResult,
      setSelectedIndex,
      openTodoDraftFromQuery,
      clearQuery,
      hideLauncherWindow,
      openResultContextMenu,
      executeSelectedResult,
    });
  }

  function startWindowDrag(event: React.MouseEvent<HTMLElement>) {
    if (event.button !== 0) {
      return;
    }

    if (isInteractiveDragTarget(event.target)) {
      return;
    }

    getCurrentWindow()
      .startDragging()
      .catch(() => {
        // Browser preview has no desktop window to drag.
      });
  }

  return (
    <main className="shell">
      <section
        key={showSettings ? "settings-page" : "launcher-page"}
        ref={launcherRef}
        className={
          showSettings
            ? "settingsPage"
            : viewMode === "ai"
              ? "launcherPage aiPage"
              : contextSession
                ? "launcherPage contextMode"
                : slashBoardActive
                  ? "launcherPage slashBoardMode"
                  : "launcherPage"
        }
        onMouseDown={startWindowDrag}
        aria-label="Easy Launcher"
      >
        {viewMode === "launcher" && !showSettings ? (
          <div className={contextSession ? "searchLine contextSearchLine" : "searchLine"}>
            <input
              autoFocus
              ref={searchInputRef}
              value={contextSession ? contextSession.filter : query}
              onChange={(event) => {
                if (contextSession) {
                  setContextSession({
                    ...contextSession,
                    filter: event.target.value,
                  });
                  setSelectedIndex(0);
                  return;
                }
                setQuery(event.target.value);
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                contextSession
                  ? `筛选操作：${contextSession.result.title}`
                  : `搜索，${toolMenuAlias || "/"} 打开快捷面板，option 进入设置`
              }
            />
            {isSearching && !contextSession ? (
              <span className="searchProgress" aria-hidden="true" />
            ) : null}
          </div>
        ) : null}


        {viewMode === "launcher" && !showSettings && appError ? (
          <ErrorNotice error={appError} onDismiss={clearError} />
        ) : null}


        {viewMode === "ai" && appError ? (
          <ErrorNotice error={appError} onDismiss={clearError} />
        ) : null}

        {!showSettings ? (
          <ActionStatus notice={actionNotice} onAction={handleActionNoticeAction} />
        ) : null}

        {viewMode === "launcher" && !showSettings && todoDraft ? (
          <TodoDraftPanel
            draft={todoDraft}
            onDraftChange={setTodoDraft}
            onCancel={cancelTodoDraft}
            onSave={saveTodoDraft}
          />
        ) : null}

        {showSettings ? (
          <>
            {appError ? <ErrorNotice error={appError} onDismiss={clearError} /> : null}
            <div className="settingsPane">
              <nav className="settingsNav" aria-label="设置分组">
                <button
                  className="settingsCloseButton"
                  type="button"
                  aria-label="关闭设置"
                  onClick={closeSettingsPanel}
                >
                  返回
                </button>
                <div className="settingsNavQuick" aria-label="设置快速定位">
                  <label className="settingsNavSearch">
                    <span>快速定位</span>
                    <input
                      ref={settingsSearchInputRef}
                      data-settings-focus="settingsSearch"
                      aria-label="搜索设置项"
                      aria-expanded={hasSettingsSearchQuery}
                      aria-controls={hasSettingsSearchQuery ? "settingsNavSearchResults" : undefined}
                      value={settingsSearchQuery}
                      onChange={(event) => setSettingsSearchQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          const target = settingsQuickMatches[0];
                          if (target) {
                            void openSettingsQuickTarget(target);
                          }
                          return;
                        }

                        if (event.key === "Escape" && settingsSearchQuery.trim()) {
                          event.preventDefault();
                          setSettingsSearchQuery("");
                        }
                      }}
                      placeholder="快捷键 / API / 隐藏"
                    />
                  </label>
                  {hasSettingsSearchQuery ? (
                    <div
                      className="settingsNavSearchResults"
                      id="settingsNavSearchResults"
                      aria-label="匹配设置项"
                    >
                      {settingsQuickMatches.length > 0 ? (
                        settingsQuickMatches.map((target) => (
                          <button
                            type="button"
                            key={target.id}
                            onClick={() => openSettingsQuickTarget(target)}
                          >
                            <strong>{target.label}</strong>
                            <small>{target.meta}</small>
                          </button>
                        ))
                      ) : (
                        <span className="settingsNavSearchEmpty">没有匹配设置项</span>
                      )}
                    </div>
                  ) : null}
                  <div
                    className={
                      carryInStatus.valid ? "settingsNavCarryIn valid" : "settingsNavCarryIn"
                    }
                    aria-live="polite"
                  >
                    <span>当前可带入</span>
                    <strong title={carryInStatus.title}>{carryInStatus.label}</strong>
                  </div>
                </div>
                {settingsGroupLabels.map((group) => (
                  <div className="settingsNavGroup" key={group.id}>
                    <span className="settingsNavGroupLabel">{group.label}</span>
                    {settingsSections
                      .filter((section) => section.group === group.id)
                      .map((section) => (
                        <button
                          className={
                            activeSettingsSection === section.id
                              ? "settingsNavItem active"
                              : "settingsNavItem"
                          }
                          type="button"
                          aria-current={activeSettingsSection === section.id ? "page" : undefined}
                          key={section.id}
                          onClick={() => setActiveSettingsSection(section.id)}
                        >
                          <span>{section.label}</span>
                          <small>{section.meta}</small>
                        </button>
                      ))}
                  </div>
                ))}
              </nav>

              <section className="settingsContent" aria-label="设置操作区">
              {activeSettingsSection === "general" ? (
                <GeneralSection
                  SegmentedControl={SegmentedControl}
                  ShortcutRecorder={ShortcutRecorder}
                  backendMessage={backendMessage}
                  pingBackend={pingBackend}
                  storageStatus={storageStatus}
                  storedShortcut={storedShortcut}
                  shortcutStatus={shortcutStatus}
                  aiShortcutStatus={aiShortcutStatus}
                  shortcutInput={shortcutInput}
                  DEFAULT_LAUNCHER_SHORTCUT={DEFAULT_LAUNCHER_SHORTCUT}
                  shortcutConflictMessage={shortcutConflictMessage}
                  setShortcutInput={setShortcutInput}
                  restoreDefaultShortcut={restoreDefaultShortcut}
                  saveLauncherShortcut={saveLauncherShortcut}
                  applyShortcut={applyShortcut}
                  doubleAltEnabled={doubleAltEnabled}
                  toggleDoubleAlt={toggleDoubleAlt}
                  startupEnabled={startupEnabled}
                  toggleStartup={toggleStartup}
                  languageOption={languageOption}
                  updateLanguageOption={updateLanguageOption}
                  aiShortcutInput={aiShortcutInput}
                  DEFAULT_AI_SHORTCUT={DEFAULT_AI_SHORTCUT}
                  setAiShortcutInput={setAiShortcutInput}
                  saveAiShortcut={saveAiShortcut}
                />
              ) : null}

              {activeSettingsSection === "search" ? (
                <SearchSection
                  SettingsActionGroup={SettingsActionGroup}
                  PathInput={PathInput}
                  searchSources={searchSources}
                  searchSourceLabels={searchSourceLabels}
                  updateSearchSource={updateSearchSource}
                  smartRankingEnabled={smartRankingEnabled}
                  updateSmartRankingEnabled={updateSmartRankingEnabled}
                  clearRankingData={clearRankingData}
                  searchWeights={searchWeights}
                  searchWeightsAreDefault={searchWeightsAreDefault}
                  updateSearchWeight={updateSearchWeight}
                  resetSearchWeights={resetSearchWeights}
                  iconCacheStatus={iconCacheStatus}
                  formatFileSize={formatFileSize}
                  refreshIconCacheStatus={refreshIconCacheStatus}
                  clearIconCache={clearIconCache}
                  everythingAdvancedOpen={everythingAdvancedOpen}
                  setEverythingAdvancedOpen={setEverythingAdvancedOpen}
                  everythingStatus={everythingStatus}
                  everythingStatusGuide={everythingStatusGuide}
                  everythingExePath={everythingExePath}
                  everythingSearchOptions={everythingSearchOptions}
                  chooseEverythingExePath={chooseEverythingExePath}
                  clearEverythingExePath={clearEverythingExePath}
                  saveEverythingExePath={saveEverythingExePath}
                  refreshEverythingStatus={refreshEverythingStatus}
                  openEverythingDownload={openEverythingDownload}
                  showEverythingHttpGuide={showEverythingHttpGuide}
                  updateEverythingSearchOption={updateEverythingSearchOption}
                  carryInForPathInput={carryInForPathInput}
                  carryInSnapshot={carryInSnapshot}
                  fileEditorPath={fileEditorPath}
                  folderEditorPath={folderEditorPath}
                  chooseEditorPath={chooseEditorPath}
                  clearEditorPath={clearEditorPath}
                  saveEditorPaths={saveEditorPaths}
                />
              ) : null}

              {activeSettingsSection === "tools" ? (
                <ToolsSection
                  ConflictBadge={ConflictBadge}
                  passwordOptions={passwordOptions}
                  savedPasswordOptions={savedPasswordOptions}
                  setPasswordOptions={setPasswordOptions}
                  passwordLengthDraftChanged={passwordLengthDraftChanged}
                  passwordLengthDraftStatus={passwordLengthDraftStatus}
                  updatePasswordOptions={updatePasswordOptions}
                  updatePasswordCharset={updatePasswordCharset}
                  setActionMessage={setActionMessage}
                />
              ) : null}

              {activeSettingsSection === "slashBoard" ? (
                <SlashBoardSection
                  ConflictBadge={ConflictBadge}
                  toolMenuAlias={toolMenuAlias}
                  setToolMenuAlias={setToolMenuAlias}
                  saveToolMenuAlias={saveToolMenuAlias}
                  toolAliasHasBlockingConflict={toolAliasHasBlockingConflict}
                  toolAliasConflicts={toolAliasConflicts}
                  conflictBadgeItems={conflictBadgeItems}
                  slashBoardAliasPresets={slashBoardAliasPresets}
                  slashBoardScopeSettings={slashBoardScopeSettings}
                  slashBoardScopes={slashBoardScopes}
                  draggedSlashBoardScope={draggedSlashBoardScope}
                  setDraggedSlashBoardScope={setDraggedSlashBoardScope}
                  slashBoardKeyboardMove={slashBoardKeyboardMove}
                  resetSlashBoardScopeSettings={resetSlashBoardScopeSettings}
                  slashBoardScopeSettingsEqual={slashBoardScopeSettingsEqual}
                  defaultSlashBoardScopeSettings={defaultSlashBoardScopeSettings}
                  updateSlashBoardScopeVisibility={updateSlashBoardScopeVisibility}
                  moveSlashBoardScope={moveSlashBoardScope}
                  handleSlashBoardScopePointerDown={handleSlashBoardScopePointerDown}
                  handleSlashBoardScopePointerEnter={handleSlashBoardScopePointerEnter}
                  handleSlashBoardScopeSortKeyDown={handleSlashBoardScopeSortKeyDown}
                />
              ) : null}

              {activeSettingsSection === "ai" ? (
                <>
                  <div className="settingsHeader">
                    <strong>AI 设置</strong>
                    <small>先配置供应商和模型，再创建助手并绑定已启用模型</small>
                  </div>
                  <SegmentedControl<AiSettingsTab>
                    ariaLabel="AI 设置子页"
                    value={activeAiSettingsTab}
                    options={[
                      { value: "providers", label: "供应商模型" },
                      { value: "assistants", label: "助手" },
                    ]}
                    onChange={setActiveAiSettingsTab}
                  />
                  {activeAiSettingsTab === "providers" ? (
                    <AiProviderSection
                      aiProviders={aiProviders}
                      aiProviderDraft={aiProviderDraft}
                      setAiProviderDraft={setAiProviderDraft}
                      selectedAiProvider={selectedAiProvider}
                      aiProviderDraftStatus={aiProviderDraftStatus}
                      aiProviderDraftChanged={aiProviderDraftChanged}
                      aiProviderNameSuggestion={aiProviderNameSuggestion}
                      aiProviderTestError={aiProviderTestError}
                      showAiApiKey={showAiApiKey}
                      setShowAiApiKey={setShowAiApiKey}
                      aiProviderModels={aiProviderModels}
                      aiModelSearch={aiModelSearch}
                      setAiModelSearch={setAiModelSearch}
                      manualAiModelName={manualAiModelName}
                      setManualAiModelName={setManualAiModelName}
                      isFetchingAiModels={isFetchingAiModels}
                      filteredAiProviderModels={filteredAiProviderModels}
                      enabledModelCountByProvider={enabledModelCountByProvider}
                      aiProviderSetupSteps={aiProviderSetupSteps}
                      aiProviderSetupAction={aiProviderSetupAction}
                      aiProviderSettingsRows={aiProviderSettingsRows}
                      draggedAiProviderId={draggedAiProviderId}
                      setDraggedAiProviderId={setDraggedAiProviderId}
                      aiProviderKeyboardMove={aiProviderKeyboardMove}
                      aiProviderTemplates={aiProviderTemplates}
                      displayLanguage={displayLanguage}
                      applyAiProviderTemplate={applyAiProviderTemplate}
                      pasteAiBaseUrlFromClipboard={pasteAiBaseUrlFromClipboard}
                      pasteAiApiKeyFromClipboard={pasteAiApiKeyFromClipboard}
                      handleAiProviderFieldKeyDown={handleAiProviderFieldKeyDown}
                      saveAiProvider={saveAiProvider}
                      saveAndTestAiProvider={saveAndTestAiProvider}
                      applyAiProviderNameSuggestion={applyAiProviderNameSuggestion}
                      copyAiProviderTestError={copyAiProviderTestError}
                      editAiProvider={editAiProvider}
                      deleteAiProvider={deleteAiProvider}
                      newAiProviderDraft={newAiProviderDraft}
                      moveAiProvider={moveAiProvider}
                      handleAiProviderPointerDown={handleAiProviderPointerDown}
                      handleAiProviderPointerEnter={handleAiProviderPointerEnter}
                      handleAiProviderSortKeyDown={handleAiProviderSortKeyDown}
                      fetchAiProviderModels={fetchAiProviderModels}
                      addManualAiProviderModel={addManualAiProviderModel}
                      toggleAiProviderModel={toggleAiProviderModel}
                      enableFirstFilteredAiProviderModel={enableFirstFilteredAiProviderModel}
                      focusSettingsTarget={focusSettingsTarget}
                    />
                  ) : null}

                  {activeAiSettingsTab === "assistants" ? (
                    <AiAssistantSection
                      aiAssistants={aiAssistants}
                      aiAssistantDraft={aiAssistantDraft}
                      setAiAssistantDraft={setAiAssistantDraft}
                      aiAssistantDraftStatus={aiAssistantDraftStatus}
                      aiAssistantDraftChanged={aiAssistantDraftChanged}
                      enabledAiModelBindings={enabledAiModelBindings}
                      selectedAssistantModelBinding={selectedAssistantModelBinding}
                      aiModelProfiles={aiModelProfiles}
                      aiProviders={aiProviders}
                      enabledAiProviderModels={enabledAiProviderModels}
                      aiAssistantIconPresets={aiAssistantIconPresets}
                      aiPromptTemplates={aiPromptTemplates}
                      customAiPromptTemplates={customAiPromptTemplates}
                      aiAssistantSettingsRows={aiAssistantSettingsRows}
                      draggedAiAssistantId={draggedAiAssistantId}
                      setDraggedAiAssistantId={setDraggedAiAssistantId}
                      aiAssistantKeyboardMove={aiAssistantKeyboardMove}
                      displayLanguage={displayLanguage}
                      assistantIconInputValue={assistantIconInputValue}
                      assistantIconLabel={assistantIconLabel}
                      assistantModelSummary={assistantModelSummary}
                      previewText={previewText}
                      isBuiltinSelectionAssistantId={isBuiltinSelectionAssistantId}
                      handleAiAssistantFieldKeyDown={handleAiAssistantFieldKeyDown}
                      handleAiPromptKeyDown={handleAiPromptKeyDown}
                      saveAiAssistant={saveAiAssistant}
                      applyAiAssistantIconPreset={applyAiAssistantIconPreset}
                      applyAiPromptTemplate={applyAiPromptTemplate}
                      saveCurrentAiPromptAsCustomTemplate={saveCurrentAiPromptAsCustomTemplate}
                      clearCustomAiPromptTemplates={clearCustomAiPromptTemplates}
                      restoreAiPromptDefault={restoreAiPromptDefault}
                      editAiAssistant={editAiAssistant}
                      deleteAiAssistant={deleteAiAssistant}
                      newAiAssistantDraft={newAiAssistantDraft}
                      moveAiAssistant={moveAiAssistant}
                      handleAiAssistantPointerDown={handleAiAssistantPointerDown}
                      handleAiAssistantPointerEnter={handleAiAssistantPointerEnter}
                      handleAiAssistantSortKeyDown={handleAiAssistantSortKeyDown}
                      setActiveAiSettingsTab={setActiveAiSettingsTab}
                      focusSettingsTarget={focusSettingsTarget}
                    />
                  ) : null}
                </>
              ) : null}

              {activeSettingsSection === "selection" ? (
                <SelectionSection
                  SettingsActionGroup={SettingsActionGroup}
                  SettingsEmpty={SettingsEmpty}
                  InlineRename={InlineRename}
                  selectionEnabled={selectionEnabled}
                  toggleSelectionEnabled={toggleSelectionEnabled}
                  captureSelectionManually={captureSelectionManually}
                  selectionTriggerMode={selectionTriggerMode}
                  updateSelectionTriggerMode={updateSelectionTriggerMode}
                  selectionMarkLimitInput={selectionMarkLimitInput}
                  selectionMarkLimit={selectionMarkLimit}
                  setSelectionMarkLimitInput={setSelectionMarkLimitInput}
                  integerFromInput={integerFromInput}
                  saveSelectionMarkLimit={saveSelectionMarkLimit}
                  clearSelectionMarks={clearSelectionMarks}
                  selectionMarks={selectionMarks}
                  selectionMarksOpen={selectionMarksOpen}
                  setSelectionMarksOpen={setSelectionMarksOpen}
                  editSelectionMark={editSelectionMark}
                  deleteSelectionMark={deleteSelectionMark}
                  loadSelectionMarks={loadSelectionMarks}
                  SELECTION_MARK_LIMIT_MIN={SELECTION_MARK_LIMIT_MIN}
                  SELECTION_MARK_LIMIT_MAX={SELECTION_MARK_LIMIT_MAX}
                  SELECTION_MARK_LIMIT_DEFAULT={SELECTION_MARK_LIMIT_DEFAULT}
                  clearCompletedTodos={clearCompletedTodos}
                  visibleSelectionActions={visibleSelectionActions}
                  enabledAiModelBindings={enabledAiModelBindings}
                  aiAssistants={aiAssistants}
                  selectionActionRows={selectionActionRows}
                  draggedSelectionActionId={draggedSelectionActionId}
                  setDraggedSelectionActionId={setDraggedSelectionActionId}
                  selectionActionKeyboardMove={selectionActionKeyboardMove}
                  handleSelectionActionSortKeyDown={handleSelectionActionSortKeyDown}
                  handleSelectionActionPointerEnter={handleSelectionActionPointerEnter}
                  handleSelectionActionPointerDown={handleSelectionActionPointerDown}
                  toggleSelectionAction={toggleSelectionAction}
                  updateSelectionActionLabel={updateSelectionActionLabel}
                  moveSelectionAction={moveSelectionAction}
                  assistantIconLabel={assistantIconLabel}
                  displayLanguage={displayLanguage}
                  setActiveSettingsSection={setActiveSettingsSection}
                  setActiveAiSettingsTab={setActiveAiSettingsTab}
                  focusSettingsTarget={focusSettingsTarget}
                />
              ) : null}

              {activeSettingsSection === "commands" ? (
                <CommandsSection
                  SettingsActionGroup={SettingsActionGroup}
                  ConflictBadge={ConflictBadge}
                  SettingsEmpty={SettingsEmpty}
                  customCommands={customCommands}
                  customCommandDraft={customCommandDraft}
                  setCustomCommandDraft={setCustomCommandDraft}
                  handleCustomCommandEditorKeyDown={handleCustomCommandEditorKeyDown}
                  customCommandNameHasBlockingConflict={customCommandNameHasBlockingConflict}
                  saveCustomCommand={saveCustomCommand}
                  resetCustomCommandDraft={resetCustomCommandDraft}
                  conflictBadgeItems={conflictBadgeItems}
                  customCommandNameConflicts={customCommandNameConflicts}
                  customCommandDraftStatus={customCommandDraftStatus}
                  customCommandDraftChanged={customCommandDraftChanged}
                  editCustomCommand={editCustomCommand}
                  deleteCustomCommand={deleteCustomCommand}
                  focusSettingsTarget={focusSettingsTarget}
                />
              ) : null}

              {activeSettingsSection === "phrases" ? (
                <PhrasesSection
                  SettingsActionGroup={SettingsActionGroup}
                  ConflictBadge={ConflictBadge}
                  SettingsEmpty={SettingsEmpty}
                  phrases={phrases}
                  phraseDraft={phraseDraft}
                  setPhraseDraft={setPhraseDraft}
                  handlePhraseEditorKeyDown={handlePhraseEditorKeyDown}
                  phraseTitleHasBlockingConflict={phraseTitleHasBlockingConflict}
                  savePhrase={savePhrase}
                  createPhraseFromClipboard={createPhraseFromClipboard}
                  resetPhraseDraft={resetPhraseDraft}
                  conflictBadgeItems={conflictBadgeItems}
                  phraseTitleConflicts={phraseTitleConflicts}
                  phraseDraftStatus={phraseDraftStatus}
                  phraseDraftChanged={phraseDraftChanged}
                  editPhrase={editPhrase}
                  deletePhrase={deletePhrase}
                  focusSettingsTarget={focusSettingsTarget}
                />
              ) : null}

              {activeSettingsSection === "webSearch" ? (
                <WebSearchSection
                  TemplatePickerActions={TemplatePickerActions}
                  SettingsActionGroup={SettingsActionGroup}
                  ConflictBadge={ConflictBadge}
                  SettingsEmpty={SettingsEmpty}
                  webSearchTemplates={webSearchTemplates}
                  webSearchTemplatePresets={webSearchTemplatePresets}
                  applyWebSearchTemplatePreset={applyWebSearchTemplatePreset}
                  restoreDefaultWebSearchTemplate={restoreDefaultWebSearchTemplate}
                  startCustomWebSearchTemplateFromPicker={startCustomWebSearchTemplateFromPicker}
                  manageCustomWebSearchTemplatesFromPicker={manageCustomWebSearchTemplatesFromPicker}
                  editWebSearchTemplate={editWebSearchTemplate}
                  createWebSearchTemplateFromClipboardUrl={createWebSearchTemplateFromClipboardUrl}
                  webSearchUrlCandidates={webSearchUrlCandidates}
                  applyWebSearchUrlCandidate={applyWebSearchUrlCandidate}
                  previewText={previewText}
                  webSearchTemplateDraft={webSearchTemplateDraft}
                  setWebSearchTemplateDraft={setWebSearchTemplateDraft}
                  handleWebSearchTemplateKeyDown={handleWebSearchTemplateKeyDown}
                  webSearchKeywordHasBlockingConflict={webSearchKeywordHasBlockingConflict}
                  saveWebSearchTemplate={saveWebSearchTemplate}
                  resetWebSearchTemplateDraft={resetWebSearchTemplateDraft}
                  webSearchKeywordConflicts={webSearchKeywordConflicts}
                  conflictBadgeItems={conflictBadgeItems}
                  webSearchTemplateDraftStatus={webSearchTemplateDraftStatus}
                  webSearchTemplateDraftChanged={webSearchTemplateDraftChanged}
                  deleteWebSearchTemplate={deleteWebSearchTemplate}
                />
              ) : null}

              {activeSettingsSection === "exclusions" ? (
                <ExclusionsSection
                  SegmentedControl={SegmentedControl}
                  SettingsActionGroup={SettingsActionGroup}
                  SettingsEmpty={SettingsEmpty}
                  exclusionRules={exclusionRules}
                  exclusionRuleDraft={exclusionRuleDraft}
                  setExclusionRuleDraft={setExclusionRuleDraft}
                  exclusionRuleDraftHasContent={exclusionRuleDraftHasContent}
                  saveExclusionRule={saveExclusionRule}
                  resetExclusionRuleDraft={resetExclusionRuleDraft}
                  exclusionRuleDraftStatus={exclusionRuleDraftStatus}
                  exclusionRuleDraftChanged={exclusionRuleDraftChanged}
                  chooseExclusionPathPattern={chooseExclusionPathPattern}
                  exclusionPathCarryIn={exclusionPathCarryIn}
                  fillExclusionFromCarryIn={fillExclusionFromCarryIn}
                  appendExclusionWildcard={appendExclusionWildcard}
                  editExclusionRule={editExclusionRule}
                  deleteExclusionRule={deleteExclusionRule}
                  exclusionMatchTypeLabel={exclusionMatchTypeLabel}
                  normalizeExclusionMatchType={normalizeExclusionMatchType}
                  focusSettingsTarget={focusSettingsTarget}
                />
              ) : null}

              {activeSettingsSection === "updates" ? (
                <UpdatesSection
                  SettingsActionGroup={SettingsActionGroup}
                  appVersion={appVersion}
                  updateStatusGuide={updateStatusGuide}
                  isCheckingUpdates={isCheckingUpdates}
                  checkForUpdates={checkForUpdates}
                  updateCheckResult={updateCheckResult}
                  openLatestReleasePage={openLatestReleasePage}
                  copyUpdateDownloadUrl={copyUpdateDownloadUrl}
                  dismissedUpdateTag={dismissedUpdateTag}
                  dismissLatestUpdate={dismissLatestUpdate}
                  includePrereleaseUpdates={includePrereleaseUpdates}
                  toggleIncludePrereleaseUpdates={toggleIncludePrereleaseUpdates}
                  formatDateTime={formatDateTime}
                />
              ) : null}

              {activeSettingsSection === "backup" ? (
                <BackupSection
                  PathInput={PathInput}
                  importPath={importPath}
                  setImportPath={setImportPath}
                  chooseImportPath={chooseImportPath}
                  exportConfig={exportConfig}
                  importConfig={importConfig}
                  applyImportPathWithUndo={applyImportPathWithUndo}
                  lastExportPath={lastExportPath}
                  openLastExportDir={openLastExportDir}
                  copyLastExportPath={copyLastExportPath}
                />
              ) : null}
              </section>
            </div>
          </>
        ) : null}

        {viewMode === "ai" && !showSettings ? (
          <div className={aiProfileMissing ? "aiPanel aiPanelSetup" : "aiPanel"}>
            <aside className="aiAssistantColumn">
              <div className="aiSidebarHeader">
                <strong>AI</strong>
                <span className="aiSidebarHeaderActions">
                  <button type="button" onClick={() => openSettingsPanel("ai")}>
                    设置
                  </button>
                  <button
                    type="button"
                    className="aiSidebarClose"
                    aria-label="关闭 AI 对话，返回搜索"
                    title="返回搜索"
                    onClick={() => {
                      void openSearchPanel();
                    }}
                  >
                    关闭
                  </button>
                </span>
              </div>
              {aiProfileMissing ? (
                <div className="aiEmptyState">
                  <strong>模型配置未完成</strong>
                  <small>需要 Base URL 和模型名称。</small>
                  <button type="button" onClick={() => openSettingsPanel("ai")}>
                    打开 AI 设置
                  </button>
                </div>
              ) : (
                <>
                  <div className="aiSidebarSectionHeader">
                    <span>
                      <strong>助手</strong>
                      <small>{aiAssistants.length} 个可用</small>
                    </span>
                  </div>
                  <div className="aiAssistantList">
                    {aiAssistants.map((assistant) => (
                      <button
                        className={
                          selectedAiAssistant?.id === assistant.id
                            ? "aiAssistantItem active"
                            : "aiAssistantItem"
                        }
                        key={assistant.id}
                        type="button"
                        onClick={() => selectAiAssistant(assistant.id)}
                      >
                        <span>{assistantIconLabel(assistant.icon, displayLanguage)}</span>
                        <strong>{assistant.name}</strong>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </aside>
            {!aiProfileMissing ? (
              <aside className="aiConversationColumn">
                <div className="aiSidebarSectionHeader conversationHeader">
                  <span>
                    <strong>{selectedAiAssistant?.name ?? "会话"}</strong>
                    <small>{aiConversations.length > 0 ? `${aiConversations.length} 条历史` : "暂无历史"}</small>
                  </span>
                  <button type="button" onClick={startNewAiConversation}>
                    新建
                  </button>
                </div>
                <div className="aiConversationList">
                  {aiConversations.map((conversation) => (
                      <div
                        className={
                          selectedAiConversation?.id === conversation.id
                            ? "aiConversationItem active"
                            : "aiConversationItem"
                        }
                        key={conversation.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (renamingAiConversationId !== conversation.id) {
                            selectAiConversation(conversation.id);
                          }
                        }}
                        onKeyDown={(event) => {
                          if (
                            (event.key === "Enter" || event.key === " ") &&
                            renamingAiConversationId !== conversation.id
                          ) {
                            event.preventDefault();
                            selectAiConversation(conversation.id);
                          }
                        }}
                      >
                        <div className="aiConversationMain">
                          {renamingAiConversationId === conversation.id ? (
                            <input
                              aria-label="会话标题"
                              autoFocus
                              value={renamingAiConversationTitle}
                              onClick={(event) => event.stopPropagation()}
                              onChange={(event) => setRenamingAiConversationTitle(event.target.value)}
                              onBlur={saveAiConversationTitle}
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  saveAiConversationTitle();
                                }
                                if (event.key === "Escape") {
                                  event.preventDefault();
                                  setRenamingAiConversationId(null);
                                }
                              }}
                            />
                          ) : (
                            <strong>{conversation.title || "新会话"}</strong>
                          )}
                          <small>{formatDateTime(conversation.lastMessageAt ?? conversation.updatedAt)}</small>
                        </div>
                        <div className="aiConversationActions">
                          <button
                            className="miniAction"
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              startRenameAiConversation(conversation);
                            }}
                          >
                            改名
                          </button>
                          <button
                            className="miniAction"
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              deleteAiConversation(conversation.id);
                            }}
                          >
                            删除
                          </button>
                        </div>
                      </div>
                  ))}
                  {aiConversations.length === 0 ? (
                    <div className="aiConversationEmpty">
                      <strong>还没有这个助手的会话</strong>
                      <small>直接在右侧输入消息，会自动保存为历史。</small>
                    </div>
                  ) : null}
                </div>
              </aside>
            ) : null}
            <section className="aiChatPane" aria-label="AI 聊天">
              <div className="aiChatHeader">
                <span className="aiChatTitle">
                  <strong>{selectedAiAssistant?.name ?? "默认助手"}</strong>
                  <small>
                    {selectedAiAssistant
                      ? assistantModelSummary(
                          selectedAiAssistant,
                          aiModelProfiles,
                          aiProviders,
                          enabledAiProviderModels,
                        )
                      : "未选择助手"}
                  </small>
                </span>
                <span className="aiChatHeaderActions">
                  <label className="aiChatModelSelect providerSelect">
                    <span>供应商</span>
                    <select
                      aria-label="聊天供应商"
                      value={selectedChatProviderId}
                      disabled={
                        !selectedAiAssistant ||
                        activeAiRequestId !== null ||
                        chatModelProviders.length === 0
                      }
                      onChange={(event) => updateSelectedAiAssistantProvider(event.target.value)}
                    >
                      <option value="" disabled>
                        未选择供应商
                      </option>
                      {chatModelProviders.map((provider) => (
                        <option key={provider.id} value={provider.id}>
                          {provider.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="aiChatModelSelect modelSelect">
                    <span>模型</span>
                    <select
                      aria-label="聊天模型"
                      value={selectedChatModelName}
                      disabled={
                        !selectedAiAssistant ||
                        activeAiRequestId !== null ||
                        selectedChatProviderModels.length === 0
                      }
                      onChange={(event) =>
                        updateSelectedAiAssistantModel(selectedChatProviderId, event.target.value)
                      }
                    >
                      <option value="" disabled>
                        未选择模型
                      </option>
                      {selectedChatProviderModels.map((model) => (
                        <option key={model.id} value={model.modelName}>
                          {model.modelName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="aiChatConversationControl">
                    {selectedAiConversation ? (
                      renamingAiConversationId === selectedAiConversation.id ? (
                        <input
                          aria-label="会话标题"
                          autoFocus
                          value={renamingAiConversationTitle}
                          onChange={(event) => setRenamingAiConversationTitle(event.target.value)}
                          onBlur={saveAiConversationTitle}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              saveAiConversationTitle();
                            }
                            if (event.key === "Escape") {
                              event.preventDefault();
                              setRenamingAiConversationId(null);
                            }
                          }}
                        />
                      ) : (
                        <button type="button" onClick={() => startRenameAiConversation(selectedAiConversation)}>
                          {selectedAiConversation.title || "新会话"}
                        </button>
                      )
                    ) : (
                      <small>新会话</small>
                    )}
                  </span>
                </span>
              </div>
              <div
                className="aiMessageList"
                ref={aiMessageListRef}
                onScroll={handleMessageListScroll}
              >
                {aiMessages.map((message) => (
                  <article className={`aiMessage ${message.role}`} key={message.id}>
                    <div className="aiMessageHeader">
                      <strong>{message.role === "user" ? "你" : "AI"}</strong>
                      <span className="aiMessageActions">
                        {message.role === "assistant" && message.content.trim() ? (
                          <button
                            className="aiMessageAction"
                            type="button"
                            onClick={() => {
                              void saveTextAsPhrase(message.content);
                            }}
                          >
                            保存为短语
                          </button>
                        ) : null}
                        <button
                          className="aiMessageAction danger"
                          type="button"
                          aria-label="删除这条消息"
                          onClick={() => {
                            if (window.confirm("删除这条消息？")) {
                              deleteAiMessage(message.id);
                            }
                          }}
                        >
                          删除
                        </button>
                      </span>
                    </div>
                    <div className="aiMessageBubble">
                      {message.content ? (
                        message.role === "user" ? (
                          <p>{message.content}</p>
                        ) : (
                          <Markdown content={message.content} />
                        )
                      ) : message.status === "streaming" ? (
                        <p className="aiTypingIndicator" aria-label="正在生成">
                          <span />
                          <span />
                          <span />
                        </p>
                      ) : null}
                      {message.error ? <small>{message.error}</small> : null}
                    </div>
                  </article>
                ))}
                {aiMessages.length === 0 ? (
                  <div className="aiEmptyState">
                    <strong>{selectedAiAssistant ? "新会话已准备好" : "选择助手后开始聊天"}</strong>
                    <small>
                      {selectedAiAssistant
                        ? `正在使用 ${selectedAiAssistant.name}，输入第一条消息即可开始。`
                        : "最近使用的助手会排在前面。"}
                    </small>
                  </div>
                ) : null}
              </div>
              <div className="aiComposer">
                <textarea
                  autoFocus
                  ref={aiInputRef}
                  value={aiInput}
                  rows={1}
                  onChange={(event) => {
                    setAiInput(event.target.value);
                    autoGrowTextarea(event.target);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      sendAiMessage();
                    }
                  }}
                  placeholder="输入消息，Enter 发送，Shift+Enter 换行"
                />
                {activeAiRequestId ? (
                  <button type="button" onClick={cancelAiMessage}>
                    取消
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={sendAiMessage}
                    disabled={!selectedAiAssistant || aiProfileMissing || aiInput.trim().length === 0}
                  >
                    发送
                  </button>
                )}
              </div>
            </section>
          </div>
        ) : null}

        {slashBoardActive ? (
          <div className="slashBoard" aria-label="Slash Board">
            <nav className="slashBoardRail" aria-label="Slash Board 范围">
              {visibleSlashBoardScopes.map((scope) => (
                <button
                  className={
                    slashBoardScope === scope.id
                      ? "slashBoardScope active"
                      : "slashBoardScope"
                  }
                  type="button"
                  aria-current={slashBoardScope === scope.id ? "page" : undefined}
                  key={scope.id}
                  onClick={() => {
                    setSlashBoardScope(scope.id);
                    setSelectedIndex(0);
                    focusSearchInput();
                  }}
                >
                  <span>{scope.label}</span>
                </button>
              ))}
            </nav>
            <section className="slashBoardPane" aria-label={`${activeSlashBoardScope.title} 内容`}>
              <header className="slashBoardHeader">
                <span>
                  <strong>{activeSlashBoardScope.title}</strong>
                  <small>{activeSlashBoardScope.subtitle}</small>
                </span>
                <div className="slashBoardHeaderActions">
                  <code>{slashBoardScopePrefix(slashBoardScope, toolMenuAlias)}</code>
                  {(() => {
                    const scopeSettingsMap: Record<SlashBoardScope, { section: SettingsSection; focusId?: string; label: string } | null> = {
                      all: null,
                      run: { section: "commands", focusId: "commandsSection", label: "自定义命令" },
                      phrase: { section: "phrases", focusId: "phrasesSection", label: "短语" },
                      mark: { section: "selection", focusId: "selectionMarksSection", label: "划词记录" },
                      web: { section: "webSearch", focusId: "webSearchSection", label: "网页搜索" },
                      tools: { section: "slashBoard", focusId: "slashBoardSection", label: "Slash Board 菜单" },
                      recent: null,
                      open: null,
                      system: null,
                    };
                    const settings = scopeSettingsMap[slashBoardScope];
                    if (!settings) {
                      return null;
                    }
                    return (
                      <button
                        type="button"
                        className="slashBoardSettingsButton"
                        aria-label={`打开${settings.label}设置`}
                        title={`打开${settings.label}设置`}
                        onClick={() => {
                          if (slashBoardScope === "mark") {
                            void openSelectionMarksSettings(`已打开设置：${settings.label}`);
                            return;
                          }
                          void openSettingsPanel(settings.section, {
                            focusId: settings.focusId,
                            message: `已打开设置：${settings.label}`,
                          });
                        }}
                      >
                        ⚙️
                      </button>
                    );
                  })()}
                </div>
              </header>
              <div className="slashBoardResults">
                {slashBoardResults.map((result, index) => (
                  <ResultRow
                    actions={
                      result.id.startsWith("mark:") ? (
                        <>
                          <span className="resultAction">{resultActionLabel(result, actionLabels)}</span>
                          <button
                            type="button"
                            className="resultDeleteButton"
                            aria-label="删除划词记录"
                            title="删除划词记录"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              setSelectedIndex(index);
                              setSlashBoardScope("mark");
                              void deleteMarkResult(result);
                            }}
                          >
                            删除
                          </button>
                        </>
                      ) : (
                        <span className="resultAction">{resultActionLabel(result, actionLabels)}</span>
                      )
                    }
                    className="slashBoardResultItem"
                    icon={resultIcon(result, kindMarks)}
                    iconPath={result.iconPath}
                    iconRetryKey={resultsRevision + slashBoardRevision}
                    key={result.id}
                    onClick={async () => {
                      setSelectedIndex(index);
                      await executeSelectedResult(result);
                    }}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setSelectedIndex(index);
                      openResultContextMenu(result);
                    }}
                    onDragStart={
                      isCarryInCandidate(result)
                        ? (event) => startResultDrag(event, result)
                        : undefined
                    }
                    onKeyDown={(event) => {
                      if (
                        event.key === "ArrowDown" ||
                        event.key === "ArrowUp" ||
                        event.key === "ArrowLeft" ||
                        event.key === "ArrowRight"
                      ) {
                        handleSearchNavigationKeyDown(event);
                        focusSearchInput();
                        return;
                      }

                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedIndex(index);
                        if (event.key === "Enter" && event.shiftKey) {
                          openResultContextMenu(result);
                          return;
                        }
                        executeSelectedResult(result);
                      }
                    }}
                    role="button"
                    ref={(element) => {
                      resultItemRefs.current[index] = element;
                    }}
                    selected={index === selectedIndex}
                  >
                    <strong>{result.title}</strong>
                    <small>{result.subtitle}</small>
                    {result.fileMetadata ? (
                      <span className="fileMetaLine">{formatFileMetadata(result.fileMetadata, formatFileSize, formatModifiedTime)}</span>
                    ) : null}
                  </ResultRow>
                ))}
                {slashBoardResults.length === 0 ? <div className="slashBoardEmpty">没有内容</div> : null}
              </div>
            </section>
          </div>
        ) : null}

        {viewMode === "launcher" && !showSettings && !todoDraft && !slashBoardActive && (contextSession || query.trim().length > 0) ? (
          <div className={contextSession ? "resultList contextResultList" : "resultList"}>
            {contextSession ? (
              <div className="contextHeader">
                <span>
                  <strong>{contextSession.result.title}</strong>
                  <small>{contextSession.result.subtitle}</small>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setContextSession(null);
                    setSelectedIndex(0);
                    setActionMessage("已返回搜索结果");
                    focusSearchInput();
                  }}
                >
                  返回
                </button>
              </div>
            ) : null}
            {displayResults.map((result, index) => {
              const isMarkResult = result.id.startsWith("mark:");
              const markPinned = pinnedResults.some((item) => item.resultId === result.id);

              return (
              <ResultRow
                actions={
                  contextSession ? (
                    <span className="resultAction">执行</span>
                  ) : (
                    <>
                      <span className="resultAction">{resultActionLabel(result, actionLabels)}</span>
                      {isMarkResult ? (
                        <>
                          <button
                            type="button"
                            className={markPinned ? "resultPinButton active" : "resultPinButton"}
                            aria-label={markPinned ? "取消置顶划词记录" : "置顶划词记录"}
                            aria-pressed={markPinned}
                            title={markPinned ? "取消置顶" : "置顶"}
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedIndex(index);
                              void setResultPinned(result, !markPinned);
                            }}
                          >
                            {markPinned ? "已置顶" : "置顶"}
                          </button>
                          <button
                            type="button"
                            className="resultDeleteButton"
                            aria-label="删除划词记录"
                            title="删除划词记录"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              setSelectedIndex(index);
                              void deleteMarkResult(result);
                            }}
                          >
                            删除
                          </button>
                        </>
                      ) : null}
                      <button
                        type="button"
                        className="resultMoreButton"
                        aria-label="更多操作"
                        title="更多操作（Shift+Enter 或右键）"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedIndex(index);
                          openResultContextMenu(result);
                        }}
                      >
                        ⋯
                      </button>
                    </>
                  )
                }
                className={[
                  contextSession ? "contextActionItem" : "",
                  contextSession && visibleContextActions[index]?.danger ? "dangerAction" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                icon={resultIcon(result, kindMarks)}
                iconPath={result.iconPath}
                iconRetryKey={resultsRevision}
                key={result.id}
                onClick={async () => {
                  setSelectedIndex(index);
                  if (contextSession) {
                    const action = visibleContextActions[index];
                    if (action) {
                      await executeContextAction(action);
                    }
                    return;
                  }
                  await executeSelectedResult(result);
                }}
                onContextMenu={(event) => {
                  if (contextSession) {
                    return;
                  }
                  event.preventDefault();
                  setSelectedIndex(index);
                  openResultContextMenu(result);
                }}
                onDragStart={
                  !contextSession && isCarryInCandidate(result)
                    ? (event) => startResultDrag(event, result)
                    : undefined
                }
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    handleSearchNavigationKeyDown(event);
                    focusSearchInput();
                    return;
                  }

                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelectedIndex(index);
                    if (contextSession) {
                      const action = visibleContextActions[index];
                      if (action) {
                        executeContextAction(action);
                      }
                      return;
                    }
                    if (event.key === "Enter" && event.shiftKey) {
                      openResultContextMenu(result);
                      return;
                    }
                    executeSelectedResult(result);
                  }
                }}
                role="button"
                ref={(element) => {
                  resultItemRefs.current[index] = element;
                }}
                selected={index === selectedIndex}
              >
                <strong>{result.title}</strong>
                <small>{result.subtitle}</small>
                {result.fileMetadata ? (
                  <span className="fileMetaLine">{formatFileMetadata(result.fileMetadata, formatFileSize, formatModifiedTime)}</span>
                ) : null}
              </ResultRow>
              );
            })}

            {displayResults.length === 0 ? <div className="emptyState">{resultEmptyMessage}</div> : null}
          </div>
        ) : null}
      </section>
    </main>
  );
}

function aiAssistantDraftEqual(
  left: AiAssistantDraft,
  right: AiAssistantDraft,
  leftModelBinding: string,
  rightModelBinding: string,
): boolean {
  return (
    (left.id ?? "") === (right.id ?? "") &&
    left.name === right.name &&
    normalizeAssistantIconId(left.icon) === normalizeAssistantIconId(right.icon) &&
    left.description === right.description &&
    leftModelBinding === rightModelBinding &&
    left.systemPrompt === right.systemPrompt &&
    left.enabled === right.enabled &&
    left.sortOrder === right.sortOrder
  );
}

export default App;
