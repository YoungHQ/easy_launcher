import { useEffect } from "react";
import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  DEFAULT_AI_SHORTCUT,
  DEFAULT_LAUNCHER_SHORTCUT,
  CUSTOM_AI_PROMPT_TEMPLATES_SETTING_KEY,
} from "../constants/appConstants";
import type { LanguageOption } from "../types";
import type {
  AiAssistant,
  AiAssistantDraft,
  AiConversation,
  AiMessage,
  AiModelProfile,
  AiProvider,
  AiProviderDraft,
  AiProviderModel,
  AiSelectionAction,
  CustomAiPromptTemplate,
  CustomCommand,
  ErrorScope,
  EverythingSearchOptions,
  EverythingStatus,
  ExclusionRule,
  IconCacheStatus,
  PasswordOptions,
  Phrase,
  PinnedResult,
  ResultAlias,
  SearchSourceSettings,
  SearchWeightSettings,
  ShortcutStatus,
  StorageStatus,
  WebSearchTemplate,
} from "../types";
import { providerToDraft, assistantToDraft } from "../utils/converters";
import { parseCustomAiPromptTemplates } from "../utils/aiTemplateUtils";
import { normalizeSelectionMarkLimit } from "../utils/resultMergeUtils";
import {
  normalizeSlashBoardScopeSettings,
  parseSlashBoardScopeSettings,
} from "../utils/slashBoardUtils";
import { normalizeLanguagePreference } from "../i18n/language";
import type { SlashBoardScopeSetting } from "../types";

type UseAppDataLoaderOptions = {
  selectedAiAssistantId: string | null;
  selectedAiProviderId: string | null;
  setShortcutStatus: Dispatch<SetStateAction<ShortcutStatus>>;
  setAiShortcutStatus: Dispatch<SetStateAction<ShortcutStatus>>;
  setAiShortcutInput: Dispatch<SetStateAction<string>>;
  setStorageStatus: Dispatch<SetStateAction<StorageStatus | null>>;
  setIconCacheStatus: Dispatch<SetStateAction<IconCacheStatus | null>>;
  setStoredShortcut: Dispatch<SetStateAction<string>>;
  setShortcutInput: Dispatch<SetStateAction<string>>;
  setSelectionTriggerMode: Dispatch<SetStateAction<"ctrl_mouse">>;
  setSelectionEnabled: Dispatch<SetStateAction<boolean>>;
  setSelectionMarkLimit: Dispatch<SetStateAction<number>>;
  setSelectionMarkLimitInput: Dispatch<SetStateAction<string>>;
  setDoubleAltEnabled: Dispatch<SetStateAction<boolean>>;
  setStartupEnabled: Dispatch<SetStateAction<boolean>>;
  setLanguageOption: Dispatch<SetStateAction<LanguageOption>>;
  setAppVersion: Dispatch<SetStateAction<string>>;
  setIncludePrereleaseUpdates: Dispatch<SetStateAction<boolean>>;
  setLastUpdateCheckAt: Dispatch<SetStateAction<string | null>>;
  setDismissedUpdateTag: Dispatch<SetStateAction<string | null>>;
  setAiModelProfiles: Dispatch<SetStateAction<AiModelProfile[]>>;
  setAiProviders: Dispatch<SetStateAction<AiProvider[]>>;
  setAiProviderModels: Dispatch<SetStateAction<AiProviderModel[]>>;
  setAiAssistants: Dispatch<SetStateAction<AiAssistant[]>>;
  setAiSelectionActions: Dispatch<SetStateAction<AiSelectionAction[]>>;
  setSelectedAiProviderId: Dispatch<SetStateAction<string | null>>;
  setAiProviderDraft: Dispatch<SetStateAction<AiProviderDraft>>;
  setSelectedAiAssistantId: Dispatch<SetStateAction<string | null>>;
  setAiAssistantDraft: Dispatch<SetStateAction<AiAssistantDraft>>;
  setAiConversations: Dispatch<SetStateAction<AiConversation[]>>;
  setSelectedAiConversationId: Dispatch<SetStateAction<string | null>>;
  setAiMessages: Dispatch<SetStateAction<AiMessage[]>>;
  setCustomAiPromptTemplates: Dispatch<SetStateAction<CustomAiPromptTemplate[]>>;
  setSearchSources: Dispatch<SetStateAction<SearchSourceSettings>>;
  setSearchWeights: Dispatch<SetStateAction<SearchWeightSettings>>;
  setSmartRankingEnabled: Dispatch<SetStateAction<boolean>>;
  setSavedPasswordOptions: Dispatch<SetStateAction<PasswordOptions>>;
  setPasswordOptions: Dispatch<SetStateAction<PasswordOptions>>;
  setToolMenuAlias: Dispatch<SetStateAction<string>>;
  setSavedToolMenuAlias: Dispatch<SetStateAction<string>>;
  setSlashBoardScopeSettings: Dispatch<SetStateAction<SlashBoardScopeSetting[]>>;
  setEverythingSearchOptions: Dispatch<SetStateAction<EverythingSearchOptions>>;
  setEverythingExePath: Dispatch<SetStateAction<string>>;
  setFileEditorPath: Dispatch<SetStateAction<string>>;
  setFolderEditorPath: Dispatch<SetStateAction<string>>;
  setCustomCommands: Dispatch<SetStateAction<CustomCommand[]>>;
  setPhrases: Dispatch<SetStateAction<Phrase[]>>;
  setWebSearchTemplates: Dispatch<SetStateAction<WebSearchTemplate[]>>;
  setExclusionRules: Dispatch<SetStateAction<ExclusionRule[]>>;
  setPinnedResults: Dispatch<SetStateAction<PinnedResult[]>>;
  setResultAliases: Dispatch<SetStateAction<ResultAlias[]>>;
  setEverythingStatus: Dispatch<SetStateAction<EverythingStatus | null>>;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
};

export function useAppDataLoader({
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
}: UseAppDataLoaderOptions) {
  useEffect(() => {
    loadRuntimeStatus();
  }, []);

  async function loadRuntimeStatus() {
    try {
      const status = await invoke<ShortcutStatus>("launcher_shortcut_status");
      setShortcutStatus(status);
      const aiStatus = await invoke<ShortcutStatus>("ai_shortcut_status");
      setAiShortcutStatus(aiStatus);
      setAiShortcutInput(aiStatus.shortcut);
    } catch (error) {
      setShortcutStatus({
        shortcut: DEFAULT_LAUNCHER_SHORTCUT,
        registered: false,
        message: "浏览器预览模式，快捷键仅在桌面端生效",
      });
      setAiShortcutStatus({
        shortcut: DEFAULT_AI_SHORTCUT,
        registered: false,
        message: "浏览器预览模式，AI 快捷键仅在桌面端生效",
      });
      showError("快捷键", "快捷键状态读取失败", error);
    }

    try {
      const status = await invoke<StorageStatus>("storage_status");
      setStorageStatus(status);
      await loadSettingsData({ includeEditorPaths: false });
    } catch (error) {
      setStorageStatus(null);
      showError("配置", "本地设置读取失败", error);
    }

    try {
      const status = await invoke<EverythingStatus>("everything_status");
      setEverythingStatus(status);
    } catch (error) {
      setEverythingStatus(null);
      showError("Everything", "Everything 状态读取失败", error);
    }
  }

  async function loadUpdateSettings() {
    try {
      const version = await invoke<string>("get_app_version");
      setAppVersion(version || "0.2.0");
    } catch {
      setAppVersion("0.2.0");
    }

    const includePrerelease = await invoke<string | null>("get_setting", {
      key: "updates.check.include_prerelease",
    });
    const lastCheckedAt = await invoke<string | null>("get_setting", {
      key: "updates.check.last_checked_at",
    });
    const dismissedTag = await invoke<string | null>("get_setting", {
      key: "updates.check.dismissed_tag",
    });
    setIncludePrereleaseUpdates(includePrerelease === "true");
    setLastUpdateCheckAt(lastCheckedAt?.trim() || null);
    setDismissedUpdateTag(dismissedTag?.trim() || null);
  }

  async function loadAiConversations(assistantId: string | null): Promise<AiConversation[]> {
    return invoke<AiConversation[]>("list_ai_conversations", {
      assistantId,
    });
  }

  async function loadAiData(
    nextAssistantId = selectedAiAssistantId,
    nextProviderId = selectedAiProviderId,
  ) {
    const [profiles, providers, providerModels, assistants, selectionActions] = await Promise.all([
      invoke<AiModelProfile[]>("list_ai_model_profiles"),
      invoke<AiProvider[]>("list_ai_providers"),
      invoke<AiProviderModel[]>("list_ai_provider_models"),
      invoke<AiAssistant[]>("list_ai_assistants"),
      invoke<AiSelectionAction[]>("list_ai_selection_actions"),
    ]);
    setAiModelProfiles(profiles);
    setAiProviders(providers);
    setAiProviderModels(providerModels);
    setAiAssistants(assistants);
    setAiSelectionActions(selectionActions);
    const activeProvider = nextProviderId
      ? providers.find((provider) => provider.id === nextProviderId)
      : null;
    if (activeProvider) {
      setSelectedAiProviderId(activeProvider.id);
      setAiProviderDraft(providerToDraft(activeProvider));
    }
    const activeAssistantId = nextAssistantId ?? null;
    setSelectedAiAssistantId(activeAssistantId);
    const activeAssistant = assistants.find((assistant) => assistant.id === activeAssistantId);
    if (activeAssistant) {
      setAiAssistantDraft(assistantToDraft(activeAssistant));
    } else if (profiles[0]) {
      setAiAssistantDraft((current) => ({ ...current, modelProfileId: profiles[0].id }));
    }
    if (activeAssistantId) {
      const conversations = await loadAiConversations(activeAssistantId);
      setAiConversations(conversations);
      const activeConversationId = conversations[0]?.id ?? null;
      setSelectedAiConversationId(activeConversationId);
      if (activeConversationId) {
        setAiMessages(
          await invoke<AiMessage[]>("list_ai_messages", { conversationId: activeConversationId }),
        );
      } else {
        setAiMessages([]);
      }
    } else {
      setAiConversations([]);
      setAiMessages([]);
    }
  }

  async function loadSettingsData(options: { includeEditorPaths: boolean }) {
    const loadedIconCacheStatus = await invoke<IconCacheStatus>("icon_cache_status");
    setIconCacheStatus(loadedIconCacheStatus);
    const shortcut = await invoke<string | null>("get_setting", {
      key: "launcher.shortcut",
    });
    setStoredShortcut(shortcut ?? DEFAULT_LAUNCHER_SHORTCUT);
    setShortcutInput(shortcut ?? DEFAULT_LAUNCHER_SHORTCUT);

    await invoke<string | null>("get_setting", {
      key: "selection.trigger.mode",
    });
    setSelectionTriggerMode("ctrl_mouse");
    const loadedSelectionEnabled = await invoke<string | null>("get_setting", {
      key: "selection.enabled",
    });
    setSelectionEnabled(loadedSelectionEnabled !== "false");
    const loadedSelectionMarkLimit = await invoke<string | null>("get_setting", {
      key: "selection.mark.limit",
    });
    const normalizedSelectionMarkLimit = normalizeSelectionMarkLimit(loadedSelectionMarkLimit);
    setSelectionMarkLimit(normalizedSelectionMarkLimit);
    setSelectionMarkLimitInput(String(normalizedSelectionMarkLimit));
    const doubleAlt = await invoke<string | null>("get_setting", {
      key: "launcher.double_alt.enabled",
    });
    setDoubleAltEnabled(doubleAlt !== "false");
    const startup = await invoke<string | null>("get_setting", {
      key: "startup.enabled",
    });
    setStartupEnabled(startup === "true");
    const loadedLanguage = await invoke<string | null>("get_setting", {
      key: "ui.language",
    });
    setLanguageOption(normalizeLanguagePreference(loadedLanguage));
    await loadUpdateSettings();
    await loadAiData();
    const loadedCustomAiPromptTemplates = await invoke<string | null>("get_setting", {
      key: CUSTOM_AI_PROMPT_TEMPLATES_SETTING_KEY,
    });
    setCustomAiPromptTemplates(parseCustomAiPromptTemplates(loadedCustomAiPromptTemplates));
    const loadedSources = await invoke<SearchSourceSettings>("get_search_source_settings");
    setSearchSources(loadedSources);
    const loadedWeights = await invoke<SearchWeightSettings>("get_search_weight_settings");
    setSearchWeights(loadedWeights);
    const loadedSmartRanking = await invoke<string | null>("get_setting", {
      key: "search.smart_ranking.enabled",
    });
    setSmartRankingEnabled(loadedSmartRanking !== "false");
    const loadedPasswordOptions = await invoke<PasswordOptions>("get_password_options");
    setSavedPasswordOptions(loadedPasswordOptions);
    setPasswordOptions(loadedPasswordOptions);
    const loadedToolMenuAlias = await invoke<string | null>("get_setting", {
      key: "tools.menu.alias",
    });
    setToolMenuAlias(loadedToolMenuAlias ?? "/");
    setSavedToolMenuAlias(loadedToolMenuAlias ?? "/");
    const loadedSlashBoardScopeSettings = await invoke<string | null>("get_setting", {
      key: "slash.board.scopes",
    });
    setSlashBoardScopeSettings(
      normalizeSlashBoardScopeSettings(parseSlashBoardScopeSettings(loadedSlashBoardScopeSettings)),
    );
    const loadedEverythingOptions = await invoke<EverythingSearchOptions>(
      "get_everything_search_options",
    );
    setEverythingSearchOptions(loadedEverythingOptions);
    const loadedEverythingExePath = await invoke<string | null>("get_setting", {
      key: "everything.exe.path",
    });
    setEverythingExePath(loadedEverythingExePath ?? "");
    if (options.includeEditorPaths) {
      const loadedFileEditorPath = await invoke<string | null>("get_setting", {
        key: "file.editor.path",
      });
      setFileEditorPath(loadedFileEditorPath ?? "");
      const loadedFolderEditorPath = await invoke<string | null>("get_setting", {
        key: "folder.editor.path",
      });
      setFolderEditorPath(loadedFolderEditorPath ?? "");
    }
    const loadedCommands = await invoke<CustomCommand[]>("list_custom_commands");
    setCustomCommands(loadedCommands);
    const loadedPhrases = await invoke<Phrase[]>("list_phrases");
    setPhrases(loadedPhrases);
    const loadedWebSearchTemplates = await invoke<WebSearchTemplate[]>(
      "list_web_search_templates",
    );
    setWebSearchTemplates(loadedWebSearchTemplates);
    const loadedExclusionRules = await invoke<ExclusionRule[]>("list_exclusion_rules");
    setExclusionRules(loadedExclusionRules);
    const loadedPinnedResults = await invoke<PinnedResult[]>("list_pinned_results");
    setPinnedResults(loadedPinnedResults);
    const loadedResultAliases = await invoke<ResultAlias[]>("list_result_aliases");
    setResultAliases(loadedResultAliases);
  }

  async function reloadSettings() {
    await loadSettingsData({ includeEditorPaths: true });
  }

  return {
    loadAiConversations,
    loadAiData,
    reloadSettings,
  };
}
