import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  ActionNoticeAction,
  AiAssistant,
  AiAssistantDraft,
  AiModelProfile,
  AiProvider,
  AiProviderDraft,
  AiProviderModel,
  AiSelectionAction,
  AiSettingsTab,
  CustomAiPromptTemplate,
  CustomCommand,
  CustomCommandDraft,
  ErrorScope,
  EverythingSearchOptions,
  ExclusionRule,
  ExclusionRuleDraft,
  LanguageOption,
  PasswordOptions,
  Phrase,
  PhraseDraft,
  SearchResult,
  SearchSourceSettings,
  SearchWeightSettings,
  SelectionMark,
  SettingsFocusTarget,
  SettingsSection,
  ShortcutRecorderTarget,
  ShortcutStatus,
  SlashBoardScopeSetting,
  UpdateCheckResult,
  WebSearchTemplate,
  WebSearchTemplateDraft,
  WebSearchUrlTemplateCandidate,
} from "../types";
import { reindexAiAssistants, reindexAiProviders, reindexSelectionActionRows } from "../utils/comparators";
import { exclusionRuleToDraft, customCommandToDraft, phraseToDraft, webSearchTemplateToDraft, assistantToDraft } from "../utils/converters";
import {
  aiAssistantDraftExactEqual,
  aiProviderDraftEqual,
  aiProviderModelMatchesExpected,
  customCommandDraftEqual,
  customCommandEqual,
  everythingSearchOptionsEqual,
  exclusionRuleDraftEqual,
  passwordOptionsEqual,
  phraseDraftEqual,
  phraseEqual,
  searchSourcesEqual,
  searchWeightsEqual,
  slashBoardScopeSettingsEqual,
  stringArrayEqual,
  webSearchTemplateDraftEqual,
  webSearchUrlCandidatesEqual,
} from "../utils/equality";
import { normalizeExclusionMatchType } from "../utils/exclusionUtils";
import { normalizeNameForConflict } from "../utils/normalizers";
import {
  assistantModelSummary,
  parseModelBindingValue,
  profileIdToModelBindingValue,
  providerModelProfileId,
} from "../utils/aiUtils";
import { customAiPromptTemplatesEqual } from "../utils/aiTemplateUtils";
import { normalizeShortcutLabelForUi, shortcutValueForTarget } from "../utils/shortcutUtils";

type UndoOptions = {
  undo?: boolean;
};

type UseActionNoticeActionsOptions = {
  query: string;
  invokeSearchWithRecents: (searchQuery: string) => Promise<SearchResult[] | null>;
  invokeWithError: <T>(
    scope: ErrorScope,
    errorTitle: string,
    fn: () => Promise<T>,
  ) => Promise<T | null>;
  openSettingsPanel: (
    section?: SettingsSection,
    options?: {
      syncWindow?: boolean;
      aiTab?: AiSettingsTab;
      focusId?: SettingsFocusTarget;
      message?: string;
    },
  ) => Promise<void>;
  setActionMessage: (message: string) => void;
  clearError: () => void;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setSelectedIndex: Dispatch<SetStateAction<number>>;
  exclusionRuleDraft: ExclusionRuleDraft;
  setExclusionRules: Dispatch<SetStateAction<ExclusionRule[]>>;
  setExclusionRuleDraft: Dispatch<SetStateAction<ExclusionRuleDraft>>;
  customCommandDraft: CustomCommandDraft;
  setCustomCommands: Dispatch<SetStateAction<CustomCommand[]>>;
  setCustomCommandDraft: Dispatch<SetStateAction<CustomCommandDraft>>;
  phraseDraft: PhraseDraft;
  setPhrases: Dispatch<SetStateAction<Phrase[]>>;
  setPhraseDraft: Dispatch<SetStateAction<PhraseDraft>>;
  setWebSearchTemplates: Dispatch<SetStateAction<WebSearchTemplate[]>>;
  webSearchTemplateDraft: WebSearchTemplateDraft;
  webSearchUrlCandidates: WebSearchUrlTemplateCandidate[];
  setWebSearchTemplateDraft: Dispatch<SetStateAction<WebSearchTemplateDraft>>;
  setWebSearchUrlCandidates: Dispatch<SetStateAction<WebSearchUrlTemplateCandidate[]>>;
  everythingExePath: string;
  saveEverythingExePath: (nextPath: string) => Promise<void>;
  everythingSearchOptions: EverythingSearchOptions;
  setEverythingSearchOptions: Dispatch<SetStateAction<EverythingSearchOptions>>;
  fileEditorPath: string;
  folderEditorPath: string;
  saveEditorPaths: (nextFileEditorPath?: string, nextFolderEditorPath?: string) => Promise<void>;
  importPath: string;
  setImportPath: Dispatch<SetStateAction<string>>;
  searchSources: SearchSourceSettings;
  setSearchSources: Dispatch<SetStateAction<SearchSourceSettings>>;
  searchWeights: SearchWeightSettings;
  setSearchWeights: Dispatch<SetStateAction<SearchWeightSettings>>;
  smartRankingEnabled: boolean;
  setSmartRankingEnabled: Dispatch<SetStateAction<boolean>>;
  selectionEnabled: boolean;
  setSelectionEnabled: Dispatch<SetStateAction<boolean>>;
  selectionMarkLimit: number;
  setSelectionMarkLimit: Dispatch<SetStateAction<number>>;
  setSelectionMarkLimitInput: Dispatch<SetStateAction<string>>;
  doubleAltEnabled: boolean;
  setDoubleAltEnabled: Dispatch<SetStateAction<boolean>>;
  startupEnabled: boolean;
  setStartupEnabled: Dispatch<SetStateAction<boolean>>;
  languageOption: LanguageOption;
  setLanguageOption: Dispatch<SetStateAction<LanguageOption>>;
  includePrereleaseUpdates: boolean;
  setIncludePrereleaseUpdates: Dispatch<SetStateAction<boolean>>;
  setUpdateCheckResult: Dispatch<SetStateAction<UpdateCheckResult | null>>;
  dismissedUpdateTag: string | null;
  setDismissedUpdateTag: Dispatch<SetStateAction<string | null>>;
  savedPasswordOptions: PasswordOptions;
  setSavedPasswordOptions: Dispatch<SetStateAction<PasswordOptions>>;
  setPasswordOptions: Dispatch<SetStateAction<PasswordOptions>>;
  shortcutStatus: ShortcutStatus;
  aiShortcutStatus: ShortcutStatus;
  applyShortcut: (
    target: ShortcutRecorderTarget,
    shortcut: string,
    successMessage: string,
    undoAction?: ActionNoticeAction,
  ) => Promise<void>;
  aiAssistantDraft: AiAssistantDraft;
  selectedAiAssistantId: string | null;
  setAiAssistantDraft: Dispatch<SetStateAction<AiAssistantDraft>>;
  setSelectedAiAssistantId: Dispatch<SetStateAction<string | null>>;
  aiProviderDraft: AiProviderDraft;
  selectedAiProviderId: string | null;
  setAiProviderDraft: Dispatch<SetStateAction<AiProviderDraft>>;
  setSelectedAiProviderId: Dispatch<SetStateAction<string | null>>;
  setAiModelSearch: Dispatch<SetStateAction<string>>;
  setManualAiModelName: Dispatch<SetStateAction<string>>;
  setAiProviderTestError: Dispatch<SetStateAction<string | null>>;
  setLastTestedAiProviderId: Dispatch<SetStateAction<string | null>>;
  customAiPromptTemplates: CustomAiPromptTemplate[];
  saveCustomAiPromptTemplates: (
    nextTemplates: CustomAiPromptTemplate[],
    successMessage: string,
    options?: { undo?: boolean; previousTemplates?: CustomAiPromptTemplate[] },
  ) => Promise<void>;
  toolMenuAlias: string;
  setToolMenuAlias: Dispatch<SetStateAction<string>>;
  setSavedToolMenuAlias: Dispatch<SetStateAction<string>>;
  slashBoardScopeSettings: SlashBoardScopeSetting[];
  saveSlashBoardScopeSettings: (
    nextSettings: SlashBoardScopeSetting[],
    successMessage?: string,
    options?: UndoOptions,
  ) => Promise<void>;
  aiProviderModels: AiProviderModel[];
  setAiProviderModels: Dispatch<SetStateAction<AiProviderModel[]>>;
  aiModelProfiles: AiModelProfile[];
  aiProviders: AiProvider[];
  aiProviderSettingsRows: AiProvider[];
  saveAiProviderOrder: (
    nextRows: AiProvider[],
    successMessage?: string,
    options?: UndoOptions,
  ) => Promise<void>;
  aiAssistants: AiAssistant[];
  aiAssistantSettingsRows: AiAssistant[];
  setAiAssistants: Dispatch<SetStateAction<AiAssistant[]>>;
  saveAiAssistantOrder: (
    nextRows: AiAssistant[],
    successMessage?: string,
    options?: UndoOptions,
  ) => Promise<void>;
  aiSelectionActions: AiSelectionAction[];
  enabledAiProviderModels: AiProviderModel[];
  selectionActionRows: AiSelectionAction[];
  saveSelectionAction: (
    action: AiSelectionAction,
    successMessage?: string,
    undoAction?: ActionNoticeAction,
  ) => Promise<void>;
  saveSelectionActionOrder: (
    nextRows: AiSelectionAction[],
    successMessage?: string,
    options?: UndoOptions,
  ) => Promise<void>;
};

export function useActionNoticeActions({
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
}: UseActionNoticeActionsOptions) {
  function showUndoUnavailableMessage() {
    setActionMessage("当前内容已变化，无法撤销");
  }

  function aiProviderModelIsReferenced(providerId: string, modelName: string) {
    const modelProfileReferencesTarget = (profileId: string | null | undefined) => {
      const value = profileId?.trim();
      if (!value) {
        return false;
      }
      const directBinding = parseModelBindingValue(value);
      if (directBinding) {
        return directBinding.providerId === providerId && directBinding.modelName === modelName;
      }
      if (value === providerModelProfileId(providerId, modelName)) {
        return true;
      }

      const profile = aiModelProfiles.find((item) => item.id === value);
      if (!profile || profile.modelName !== modelName) {
        return false;
      }
      const provider = aiProviders.find(
        (item) =>
          item.id === providerId &&
          item.providerType === profile.providerType &&
          item.baseUrl.trim() === profile.baseUrl.trim(),
      );
      return Boolean(provider);
    };

    return (
      modelProfileReferencesTarget(aiAssistantDraft.modelProfileId) ||
      aiAssistants.some((assistant) => modelProfileReferencesTarget(assistant.modelProfileId)) ||
      aiSelectionActions.some(
        (action) =>
          (action.lastProviderId === providerId && action.lastModelName === modelName) ||
          modelProfileReferencesTarget(action.assistantModelProfileId),
      )
    );
  }

  async function handleActionNoticeAction(action: ActionNoticeAction) {
    if (action.id === "openSettings") {
      await openSettingsPanel(action.section, {
        aiTab: action.aiTab,
        focusId: action.focusId,
        message: `已打开设置：${action.label}`,
      });
      return;
    }

    if (action.id === "undoExclusion") {
      await invokeWithError("配置", `撤销隐藏失败：${action.resultTitle}`, async () => {
        const currentRules = await invoke<ExclusionRule[]>("list_exclusion_rules");
        const currentRule = currentRules.find((rule) => rule.id === action.ruleId);
        if (
          !currentRule ||
          currentRule.pattern !== action.expectedPattern ||
          normalizeExclusionMatchType(currentRule.matchType, currentRule.pattern) !==
            normalizeExclusionMatchType(action.expectedMatchType, action.expectedPattern)
        ) {
          setExclusionRules(currentRules);
          showUndoUnavailableMessage();
          return;
        }

        await invoke("delete_exclusion_rule", { id: action.ruleId });
        const loadedExclusionRules = await invoke<ExclusionRule[]>("list_exclusion_rules");
        setExclusionRules(loadedExclusionRules);
        const response = await invokeSearchWithRecents(query);
        if (response !== null) {
          setSearchResults(response);
          setSelectedIndex(0);
        }
        setActionMessage(`已撤销隐藏：${action.resultTitle}`);
        clearError();
      });
      return;
    }

    if (action.id === "undoExclusionRuleDelete") {
      await invokeWithError("配置", `撤销隐藏规则删除失败：${action.rule.pattern}`, async () => {
        const currentRules = await invoke<ExclusionRule[]>("list_exclusion_rules");
        const expectedMatchType = normalizeExclusionMatchType(
          action.rule.matchType,
          action.rule.pattern,
        );
        const idConflict = currentRules.find((rule) => rule.id === action.rule.id);
        const ruleConflict = currentRules.find((rule) => {
          const currentMatchType = normalizeExclusionMatchType(rule.matchType, rule.pattern);
          return (
            rule.id !== action.rule.id &&
            currentMatchType === expectedMatchType &&
            rule.pattern.trim().toLowerCase() === action.rule.pattern.trim().toLowerCase()
          );
        });
        if (idConflict || ruleConflict) {
          setExclusionRules(currentRules);
          showUndoUnavailableMessage();
          return;
        }

        await invoke<ExclusionRule>("save_exclusion_rule", {
          input: exclusionRuleToDraft(action.rule),
        });
        const loadedExclusionRules = await invoke<ExclusionRule[]>("list_exclusion_rules");
        const response = await invokeSearchWithRecents(query);
        setExclusionRules(loadedExclusionRules);
        if (response !== null) {
          setSearchResults(response);
        }
        setActionMessage(`已撤销删除隐藏规则：${action.rule.pattern}`);
        clearError();
      });
      return;
    }

    if (action.id === "restoreExclusionRuleDraft") {
      if (!exclusionRuleDraftEqual(exclusionRuleDraft, action.expectedDraft)) {
        showUndoUnavailableMessage();
        return;
      }

      setExclusionRuleDraft(action.draft);
      setActionMessage("已撤销隐藏规则草稿修改");
      return;
    }

    if (action.id === "undoCustomCommand") {
      await invokeWithError("配置", `撤销自定义命令失败：${action.commandName}`, async () => {
        const currentCommands = await invoke<CustomCommand[]>("list_custom_commands");
        const currentCommand = currentCommands.find((command) => command.id === action.commandId);
        if (!currentCommand || !customCommandEqual(currentCommand, action.expectedCommand)) {
          setCustomCommands(currentCommands);
          showUndoUnavailableMessage();
          return;
        }

        if (action.previousCommand) {
          await invoke<CustomCommand>("save_custom_command", {
            input: customCommandToDraft(action.previousCommand),
          });
        } else {
          await invoke("delete_custom_command", { id: action.commandId });
        }

        const commands = await invoke<CustomCommand[]>("list_custom_commands");
        const response = await invokeSearchWithRecents(query);
        setCustomCommands(commands);
        if (response !== null) {
          setSearchResults(response);
        }
        if (customCommandDraft.id === action.commandId) {
          setCustomCommandDraft(
            action.previousCommand
              ? customCommandToDraft(action.previousCommand)
              : { name: "", commandType: "url", target: "" },
          );
        }
        setActionMessage(`已撤销自定义命令：${action.commandName}`);
        clearError();
      });
      return;
    }

    if (action.id === "undoCustomCommandDelete") {
      await invokeWithError("配置", `撤销自定义命令删除失败：${action.command.name}`, async () => {
        const currentCommands = await invoke<CustomCommand[]>("list_custom_commands");
        const idConflict = currentCommands.find((command) => command.id === action.command.id);
        const nameConflict = currentCommands.find(
          (command) =>
            command.id !== action.command.id &&
            normalizeNameForConflict(command.name) === normalizeNameForConflict(action.command.name),
        );
        if (idConflict || nameConflict) {
          setCustomCommands(currentCommands);
          showUndoUnavailableMessage();
          return;
        }

        await invoke<CustomCommand>("save_custom_command", {
          input: customCommandToDraft(action.command),
        });
        const commands = await invoke<CustomCommand[]>("list_custom_commands");
        const response = await invokeSearchWithRecents(query);
        setCustomCommands(commands);
        if (response !== null) {
          setSearchResults(response);
        }
        setActionMessage(`已撤销删除：${action.command.name}`);
        clearError();
      });
      return;
    }

    if (action.id === "restoreCustomCommandDraft") {
      if (!customCommandDraftEqual(customCommandDraft, action.expectedDraft)) {
        showUndoUnavailableMessage();
        return;
      }

      setCustomCommandDraft(action.draft);
      setActionMessage("已撤销自定义命令草稿修改");
      return;
    }

    if (action.id === "undoPhrase") {
      await invokeWithError("配置", `撤销快捷短语失败：${action.phraseTitle}`, async () => {
        const currentPhrases = await invoke<Phrase[]>("list_phrases");
        const currentPhrase = currentPhrases.find((phrase) => phrase.id === action.phraseId);
        if (!currentPhrase || !phraseEqual(currentPhrase, action.expectedPhrase)) {
          setPhrases(currentPhrases);
          showUndoUnavailableMessage();
          return;
        }

        if (action.previousPhrase) {
          await invoke<Phrase>("save_phrase", {
            input: phraseToDraft(action.previousPhrase),
          });
        } else {
          await invoke("delete_phrase", { id: action.phraseId });
        }

        const loadedPhrases = await invoke<Phrase[]>("list_phrases");
        const response = await invokeSearchWithRecents(query);
        setPhrases(loadedPhrases);
        if (response !== null) {
          setSearchResults(response);
        }
        if (phraseDraft.id === action.phraseId) {
          setPhraseDraft(
            action.previousPhrase ? phraseToDraft(action.previousPhrase) : { title: "", text: "" },
          );
        }
        setActionMessage(`已撤销快捷短语：${action.phraseTitle}`);
        clearError();
      });
      return;
    }

    if (action.id === "undoPhraseDelete") {
      await invokeWithError("配置", `撤销快捷短语删除失败：${action.phrase.title}`, async () => {
        const currentPhrases = await invoke<Phrase[]>("list_phrases");
        const idConflict = currentPhrases.find((phrase) => phrase.id === action.phrase.id);
        const titleConflict = currentPhrases.find(
          (phrase) =>
            phrase.id !== action.phrase.id &&
            normalizeNameForConflict(phrase.title) === normalizeNameForConflict(action.phrase.title),
        );
        if (idConflict || titleConflict) {
          setPhrases(currentPhrases);
          showUndoUnavailableMessage();
          return;
        }

        await invoke<Phrase>("save_phrase", {
          input: phraseToDraft(action.phrase),
        });
        const loadedPhrases = await invoke<Phrase[]>("list_phrases");
        const response = await invokeSearchWithRecents(query);
        setPhrases(loadedPhrases);
        if (response !== null) {
          setSearchResults(response);
        }
        setActionMessage(`已撤销删除：${action.phrase.title}`);
        clearError();
      });
      return;
    }

    if (action.id === "restorePhraseDraft") {
      if (!phraseDraftEqual(phraseDraft, action.expectedDraft)) {
        showUndoUnavailableMessage();
        return;
      }

      setPhraseDraft(action.draft);
      setActionMessage("已撤销短语草稿修改");
      return;
    }

    if (action.id === "undoWebSearchTemplateDelete") {
      await invokeWithError(
        "配置",
        `撤销网页搜索模板删除失败：${action.template.name}`,
        async () => {
          const currentTemplates = await invoke<WebSearchTemplate[]>("list_web_search_templates");
          const idConflict = currentTemplates.find(
            (template) => template.id === action.template.id,
          );
          const keywordConflict = currentTemplates.find(
            (template) =>
              template.id !== action.template.id &&
              template.keyword.trim().toLowerCase() ===
                action.template.keyword.trim().toLowerCase(),
          );
          if (idConflict || keywordConflict) {
            setWebSearchTemplates(currentTemplates);
            showUndoUnavailableMessage();
            return;
          }

          await invoke<WebSearchTemplate>("save_web_search_template", {
            input: webSearchTemplateToDraft(action.template),
          });
          const loadedWebSearchTemplates = await invoke<WebSearchTemplate[]>(
            "list_web_search_templates",
          );
          const response = await invokeSearchWithRecents(query);
          setWebSearchTemplates(loadedWebSearchTemplates);
          if (response !== null) {
            setSearchResults(response);
          }
          setActionMessage(`已撤销删除：${action.template.name}`);
          clearError();
        },
      );
      return;
    }

    if (action.id === "restoreEverythingPath") {
      if (everythingExePath !== action.expectedPath) {
        showUndoUnavailableMessage();
        return;
      }
      await saveEverythingExePath(action.path);
      return;
    }

    if (action.id === "restoreEverythingSearchOptions") {
      if (!everythingSearchOptionsEqual(everythingSearchOptions, action.expectedOptions)) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("配置", "Everything 搜索选项撤销失败", async () => {
        setEverythingSearchOptions(action.options);
        await invoke("set_everything_search_options", {
          options: action.options,
        });
        const response = await invokeSearchWithRecents(query);
        if (response !== null) {
          setSearchResults(response);
        }
        setActionMessage("已撤销 Everything 搜索选项修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreEditorPaths") {
      if (
        fileEditorPath !== action.expectedFilePath ||
        folderEditorPath !== action.expectedFolderPath
      ) {
        showUndoUnavailableMessage();
        return;
      }
      await saveEditorPaths(action.filePath, action.folderPath);
      return;
    }

    if (action.id === "restoreImportPath") {
      if (importPath !== action.expectedPath) {
        showUndoUnavailableMessage();
        return;
      }

      setImportPath(action.path);
      setActionMessage("已撤销配置导入路径修改");
      return;
    }

    if (action.id === "restoreSearchSources") {
      if (!searchSourcesEqual(searchSources, action.expectedSources)) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("配置", "搜索源设置撤销失败", async () => {
        setSearchSources(action.sources);
        await invoke("set_search_source_settings", {
          settings: action.sources,
        });
        const response = await invokeSearchWithRecents(query);
        if (response !== null) {
          setSearchResults(response);
        }
        setActionMessage("已撤销搜索源设置修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreSearchWeights") {
      if (!searchWeightsEqual(searchWeights, action.expectedWeights)) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("配置", "搜索权重撤销失败", async () => {
        setSearchWeights(action.weights);
        await invoke("set_search_weight_settings", {
          settings: action.weights,
        });
        const response = await invokeSearchWithRecents(query);
        if (response !== null) {
          setSearchResults(response);
        }
        setActionMessage("已撤销搜索权重修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreSmartRankingEnabled") {
      if (smartRankingEnabled !== action.expectedEnabled) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("配置", "智能排序设置撤销失败", async () => {
        setSmartRankingEnabled(action.enabled);
        await invoke("set_setting", {
          key: "search.smart_ranking.enabled",
          value: action.enabled ? "true" : "false",
        });
        const response = await invokeSearchWithRecents(query);
        if (response !== null) {
          setSearchResults(response);
        }
        setActionMessage("已撤销智能排序设置修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreSelectionEnabled") {
      if (selectionEnabled !== action.expectedEnabled) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("划词", "划词功能开关撤销失败", async () => {
        await invoke("set_setting", {
          key: "selection.enabled",
          value: String(action.enabled),
        });
        setSelectionEnabled(action.enabled);
        setActionMessage("已撤销划词功能开关修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreSelectionMarkLimit") {
      if (selectionMarkLimit !== action.expectedLimit) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("配置", "划词记录上限撤销失败", async () => {
        const marks = await invoke<SelectionMark[]>("list_selection_marks");
        if (marks.length > action.limit) {
          showUndoUnavailableMessage();
          return;
        }
        const pruned = await invoke<number>("set_selection_mark_limit", {
          limit: action.limit,
        });
        if (pruned > 0) {
          showUndoUnavailableMessage();
          return;
        }
        setSelectionMarkLimit(action.limit);
        setSelectionMarkLimitInput(String(action.limit));
        const response = await invokeSearchWithRecents(query);
        if (response !== null) {
          setSearchResults(response);
        }
        setActionMessage("已撤销划词记录上限修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreDoubleAltEnabled") {
      if (doubleAltEnabled !== action.expectedEnabled) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("快捷键", "双击 Alt 设置撤销失败", async () => {
        await invoke("set_setting", {
          key: "launcher.double_alt.enabled",
          value: String(action.enabled),
        });
        setDoubleAltEnabled(action.enabled);
        setActionMessage("已撤销双击 Alt 唤起设置修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreStartupEnabled") {
      if (startupEnabled !== action.expectedEnabled) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("系统", "开机自启动撤销失败", async () => {
        await invoke("set_startup_enabled", {
          enabled: action.enabled,
        });
        setStartupEnabled(action.enabled);
        setActionMessage("已撤销开机自启动设置修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreLanguageOption") {
      if (languageOption !== action.expectedOption) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("配置", "语言设置撤销失败", async () => {
        await invoke("set_setting", {
          key: "ui.language",
          value: action.option,
        });
        setLanguageOption(action.option);
        setActionMessage("已撤销语言设置修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreIncludePrereleaseUpdates") {
      if (includePrereleaseUpdates !== action.expectedEnabled) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("更新", "更新检查偏好撤销失败", async () => {
        await invoke("set_setting", {
          key: "updates.check.include_prerelease",
          value: String(action.enabled),
        });
        setIncludePrereleaseUpdates(action.enabled);
        setUpdateCheckResult(null);
        setActionMessage("已撤销更新检查偏好修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreDismissedUpdateTag") {
      if (dismissedUpdateTag !== action.expectedTag) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("更新", "忽略版本撤销失败", async () => {
        await invoke("set_setting", {
          key: "updates.check.dismissed_tag",
          value: action.tag ?? "",
        });
        setDismissedUpdateTag(action.tag);
        setActionMessage("已撤销忽略版本");
        clearError();
      });
      return;
    }

    if (action.id === "restorePasswordOptions") {
      if (!passwordOptionsEqual(savedPasswordOptions, action.expectedOptions)) {
        showUndoUnavailableMessage();
        return;
      }
      await invokeWithError("配置", "随机密码设置撤销失败", async () => {
        const restoredOptions = await invoke<PasswordOptions>("set_password_options", {
          options: action.options,
        });
        setSavedPasswordOptions(restoredOptions);
        setPasswordOptions(restoredOptions);
        const response = await invokeSearchWithRecents(query);
        if (response !== null) {
          setSearchResults(response);
        }
        setActionMessage("已撤销随机密码设置修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreShortcut") {
      if (
        normalizeShortcutLabelForUi(
          shortcutValueForTarget(action.target, shortcutStatus.shortcut, aiShortcutStatus.shortcut),
        ) !== normalizeShortcutLabelForUi(action.expectedShortcut)
      ) {
        showUndoUnavailableMessage();
        return;
      }
      await applyShortcut(action.target, action.shortcut, "已撤销快捷键恢复默认");
      return;
    }

    if (action.id === "restoreAiPromptDraft") {
      const currentAssistantId = aiAssistantDraft.id ?? null;
      if (
        currentAssistantId !== action.assistantId ||
        aiAssistantDraft.systemPrompt !== action.expectedPrompt
      ) {
        showUndoUnavailableMessage();
        return;
      }

      setAiAssistantDraft((current) => ({
        ...current,
        systemPrompt: action.prompt,
      }));
      setActionMessage("已撤销提示词草稿修改");
      return;
    }

    if (action.id === "restoreAiAssistantIconDraft") {
      const currentAssistantId = aiAssistantDraft.id ?? null;
      if (
        currentAssistantId !== action.assistantId ||
        aiAssistantDraft.icon !== action.expectedIcon
      ) {
        showUndoUnavailableMessage();
        return;
      }

      setAiAssistantDraft((current) => ({
        ...current,
        icon: action.icon,
      }));
      setActionMessage("已撤销助手图标填入");
      return;
    }

    if (action.id === "restoreAiAssistantDraft") {
      if (
        !aiAssistantDraftExactEqual(aiAssistantDraft, action.expectedDraft) ||
        selectedAiAssistantId !== action.expectedSelectedAssistantId
      ) {
        showUndoUnavailableMessage();
        return;
      }

      setAiAssistantDraft(action.draft);
      setSelectedAiAssistantId(action.selectedAssistantId);
      setActionMessage("已撤销助手草稿切换");
      return;
    }

    if (action.id === "restoreAiProviderDraft") {
      if (
        !aiProviderDraftEqual(aiProviderDraft, action.expectedDraft) ||
        selectedAiProviderId !== action.expectedSelectedProviderId
      ) {
        showUndoUnavailableMessage();
        return;
      }

      setAiProviderDraft(action.draft);
      setSelectedAiProviderId(action.selectedProviderId);
      setAiModelSearch("");
      setManualAiModelName("");
      setAiProviderTestError(null);
      setLastTestedAiProviderId(null);
      setActionMessage("已撤销供应商草稿切换");
      return;
    }

    if (action.id === "restoreAiProviderDraftFields") {
      const currentProviderId = aiProviderDraft.id ?? null;
      if (
        currentProviderId !== action.providerId ||
        aiProviderDraft.name !== action.expectedName ||
        aiProviderDraft.baseUrl !== action.expectedBaseUrl
      ) {
        showUndoUnavailableMessage();
        return;
      }

      setAiProviderDraft((current) => ({
        ...current,
        name: action.name,
        baseUrl: action.baseUrl,
      }));
      setAiProviderTestError(null);
      setLastTestedAiProviderId(null);
      setActionMessage("已撤销供应商模板填入");
      return;
    }

    if (action.id === "restoreAiProviderApiKeyDraft") {
      const currentProviderId = aiProviderDraft.id ?? null;
      if (
        currentProviderId !== action.providerId ||
        aiProviderDraft.apiKey !== action.expectedApiKey
      ) {
        showUndoUnavailableMessage();
        return;
      }

      setAiProviderDraft((current) => ({
        ...current,
        apiKey: action.apiKey,
      }));
      setAiProviderTestError(null);
      setLastTestedAiProviderId(null);
      setActionMessage("已撤销 API Key 粘贴");
      return;
    }

    if (action.id === "restoreCustomAiPromptTemplates") {
      if (!customAiPromptTemplatesEqual(customAiPromptTemplates, action.expectedTemplates)) {
        showUndoUnavailableMessage();
        return;
      }

      await saveCustomAiPromptTemplates(action.templates, "已撤销自定义提示词模板修改");
      return;
    }

    if (action.id === "restoreWebSearchTemplateDraft") {
      if (
        !webSearchTemplateDraftEqual(webSearchTemplateDraft, action.expectedDraft) ||
        !webSearchUrlCandidatesEqual(webSearchUrlCandidates, action.expectedCandidates)
      ) {
        showUndoUnavailableMessage();
        return;
      }

      setWebSearchTemplateDraft(action.previousDraft);
      setWebSearchUrlCandidates(action.previousCandidates);
      setActionMessage("已撤销网页模板草稿修改");
      return;
    }

    if (action.id === "restoreToolMenuAlias") {
      if (toolMenuAlias.trim() !== action.expectedAlias) {
        showUndoUnavailableMessage();
        return;
      }

      await invokeWithError("配置", "快捷入口 Alias 撤销失败", async () => {
        await invoke("set_setting", {
          key: "tools.menu.alias",
          value: action.alias,
        });
        setToolMenuAlias(action.alias);
        setSavedToolMenuAlias(action.alias);
        const response = await invokeSearchWithRecents(query);
        if (response !== null) {
          setSearchResults(response);
        }
        setActionMessage("已撤销快捷入口 Alias 修改");
        clearError();
      });
      return;
    }

    if (action.id === "restoreSlashBoardScopeSettings") {
      if (!slashBoardScopeSettingsEqual(slashBoardScopeSettings, action.expectedSettings)) {
        showUndoUnavailableMessage();
        return;
      }

      await saveSlashBoardScopeSettings(action.settings, "已撤销 Slash Board 菜单修改", {
        undo: false,
      });
      return;
    }

    if (action.id === "restoreAiProviderModelEnabled") {
      const currentModel = aiProviderModels.find(
        (model) =>
          model.providerId === action.providerId && model.modelName === action.modelName,
      );
      if (!currentModel || currentModel.enabled !== action.expectedEnabled) {
        showUndoUnavailableMessage();
        return;
      }

      await invokeWithError("AI", "模型启用状态撤销失败", async () => {
        const updated = await invoke<AiProviderModel>("set_ai_provider_model_enabled", {
          providerId: action.providerId,
          modelName: action.modelName,
          enabled: action.enabled,
        });
        setAiProviderModels((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        );
        setActionMessage(`已撤销模型启用状态：${action.modelName}`);
        clearError();
      });
      return;
    }

    if (action.id === "restoreManualAiProviderModel") {
      const currentModel = aiProviderModels.find(
        (model) =>
          model.providerId === action.expectedModel.providerId &&
          model.modelName === action.expectedModel.modelName,
      );
      if (!currentModel || !aiProviderModelMatchesExpected(currentModel, action.expectedModel)) {
        showUndoUnavailableMessage();
        return;
      }
      if (
        !action.previousModel &&
        aiProviderModelIsReferenced(action.expectedModel.providerId, action.expectedModel.modelName)
      ) {
        showUndoUnavailableMessage();
        return;
      }

      await invokeWithError("AI", "手动添加模型撤销失败", async () => {
        if (action.previousModel) {
          const restored = await invoke<AiProviderModel>("save_ai_provider_model", {
            input: {
              id: action.previousModel.id,
              providerId: action.previousModel.providerId,
              modelName: action.previousModel.modelName,
              enabled: action.previousModel.enabled,
              sortOrder: action.previousModel.sortOrder,
            },
          });
          setAiProviderModels((current) =>
            current.map((item) =>
              item.providerId === restored.providerId && item.modelName === restored.modelName
                ? restored
                : item,
            ),
          );
          setActionMessage(`已撤销模型启用：${restored.modelName}`);
        } else {
          const deleted = await invoke<boolean>("delete_ai_provider_model", {
            providerId: action.expectedModel.providerId,
            modelName: action.expectedModel.modelName,
          });
          if (!deleted) {
            showUndoUnavailableMessage();
            return;
          }
          setAiProviderModels((current) =>
            current.filter((item) => item.id !== action.expectedModel.id),
          );
          setActionMessage(`已撤销手动添加模型：${action.expectedModel.modelName}`);
        }
        clearError();
      });
      return;
    }

    if (action.id === "restoreAiAssistantModelBinding") {
      const currentAssistant = aiAssistants.find(
        (assistant) => assistant.id === action.assistantId,
      );
      const currentBinding = currentAssistant
        ? parseModelBindingValue(
            profileIdToModelBindingValue(
              currentAssistant.modelProfileId,
              aiModelProfiles,
              aiProviders,
              enabledAiProviderModels,
            ),
          )
        : null;
      const previousModelAvailable = enabledAiProviderModels.some(
        (model) => model.providerId === action.providerId && model.modelName === action.modelName,
      );
      if (
        !currentAssistant ||
        !currentBinding ||
        currentBinding.providerId !== action.expectedProviderId ||
        currentBinding.modelName !== action.expectedModelName ||
        !previousModelAvailable
      ) {
        showUndoUnavailableMessage();
        return;
      }

      await invokeWithError("AI", `聊天模型切换撤销失败：${action.assistantName}`, async () => {
        const assistant = await invoke<AiAssistant>("set_ai_assistant_model", {
          assistantId: action.assistantId,
          providerId: action.providerId,
          modelName: action.modelName,
        });
        setAiAssistants((current) =>
          current.map((item) => (item.id === assistant.id ? assistant : item)),
        );
        setAiAssistantDraft((current) =>
          current.id === assistant.id ? assistantToDraft(assistant) : current,
        );
        setActionMessage(`已撤销聊天模型切换：${assistantModelSummary(
          assistant,
          aiModelProfiles,
          aiProviders,
          enabledAiProviderModels,
        )}`);
        clearError();
      });
      return;
    }

    if (action.id === "restoreSelectionActionVisibility") {
      const currentAction = selectionActionRows.find(
        (row) => row.assistantId === action.assistantId,
      );
      if (!currentAction || currentAction.showInSelection !== action.expectedShowInSelection) {
        showUndoUnavailableMessage();
        return;
      }

      await saveSelectionAction(
        {
          ...currentAction,
          showInSelection: action.showInSelection,
        },
        `已撤销划词显示设置：${currentAction.selectionLabel}`,
      );
      return;
    }

    if (action.id === "restoreSelectionActionLabel") {
      const currentAction = selectionActionRows.find(
        (row) => row.assistantId === action.assistantId,
      );
      if (!currentAction || currentAction.selectionLabel !== action.expectedSelectionLabel) {
        showUndoUnavailableMessage();
        return;
      }

      await saveSelectionAction(
        {
          ...currentAction,
          selectionLabel: action.selectionLabel,
        },
        `已撤销划词显示名称：${action.selectionLabel}`,
      );
      return;
    }

    if (action.id === "restoreAiProviderOrder") {
      if (
        !stringArrayEqual(
          aiProviderSettingsRows.map((provider) => provider.id),
          action.expectedOrder,
        )
      ) {
        showUndoUnavailableMessage();
        return;
      }

      const providersById = new Map(aiProviders.map((provider) => [provider.id, provider] as const));
      const restoredRows = action.previousOrder
        .map((providerId) => providersById.get(providerId))
        .filter((provider): provider is AiProvider => Boolean(provider));
      if (restoredRows.length !== aiProviders.length) {
        showUndoUnavailableMessage();
        return;
      }

      await saveAiProviderOrder(reindexAiProviders(restoredRows), "已撤销供应商排序", {
        undo: false,
      });
      return;
    }

    if (action.id === "restoreAiAssistantOrder") {
      if (
        !stringArrayEqual(
          aiAssistantSettingsRows.map((assistant) => assistant.id),
          action.expectedOrder,
        )
      ) {
        showUndoUnavailableMessage();
        return;
      }

      const assistantsById = new Map(
        aiAssistants.map((assistant) => [assistant.id, assistant] as const),
      );
      const restoredRows = action.previousOrder
        .map((assistantId) => assistantsById.get(assistantId))
        .filter((assistant): assistant is AiAssistant => Boolean(assistant));
      if (restoredRows.length !== aiAssistants.length) {
        showUndoUnavailableMessage();
        return;
      }

      await saveAiAssistantOrder(reindexAiAssistants(restoredRows), "已撤销助手排序", {
        undo: false,
      });
      return;
    }

    if (action.id === "restoreSelectionActionOrder") {
      if (
        !stringArrayEqual(
          selectionActionRows.map((row) => row.assistantId),
          action.expectedOrder,
        )
      ) {
        showUndoUnavailableMessage();
        return;
      }

      const rowsByAssistantId = new Map(
        selectionActionRows.map((row) => [row.assistantId, row] as const),
      );
      const restoredRows = action.previousOrder
        .map((assistantId) => rowsByAssistantId.get(assistantId))
        .filter((row): row is AiSelectionAction => Boolean(row));
      if (restoredRows.length !== selectionActionRows.length) {
        showUndoUnavailableMessage();
        return;
      }

      await saveSelectionActionOrder(
        reindexSelectionActionRows(restoredRows),
        "已撤销划词助手排序",
        { undo: false },
      );
    }
  }

  return { handleActionNoticeAction };
}
