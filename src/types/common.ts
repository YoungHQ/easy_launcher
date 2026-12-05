// 通用类型定义

import type { LanguagePreference } from "../i18n/language";
import type { SettingsSection, SettingsFocusTarget, ExclusionRule, ExclusionRuleDraft } from "./settings";
import type { CustomCommand, CustomCommandDraft, Phrase, PhraseDraft, WebSearchTemplate, WebSearchTemplateDraft, WebSearchUrlTemplateCandidate, EverythingSearchOptions, SearchSourceSettings, SearchWeightSettings, PasswordOptions } from "./settings";
import type { AiAssistantDraft, AiProviderDraft, CustomAiPromptTemplate, AiSelectionAction, AiAssistant, AiProvider, AiProviderModel, AiMessage } from "./ai";
import type { SearchResult, ResultKind } from "./search";
import type { StoredExclusionMatchType } from "./settings";

export type ViewMode = "launcher" | "ai";

export type LanguageOption = LanguagePreference;

export type SlashBoardScope = "all" | "run" | "phrase" | "mark" | "web" | "tools" | "recent" | "open" | "system";

export type SlashBoardScopeSetting = {
  id: SlashBoardScope;
  visible: boolean;
};

export type ConflictTone = "danger" | "warning";

export type ConflictTarget =
  | {
      type: "toolsAlias";
    }
  | {
      type: "webTemplate";
      templateId: string;
    };

export type ConflictSource = {
  id: string;
  message: string;
  tone: ConflictTone;
  blocking: boolean;
  target?: ConflictTarget;
};

export type ConflictBadgeItem = {
  id: string;
  message: string;
  tone?: ConflictTone;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
};

export type ResultContextActionId =
  | "execute"
  | "pinResult"
  | "unpinResult"
  | "addAlias"
  | "deleteAlias"
  | "openParent"
  | "revealPath"
  | "copyPath"
  | "copyName"
  | "copyFile"
  | "showNativeContextMenu"
  | "openConfiguredEditor"
  | "setEverythingPath"
  | "setFileEditor"
  | "setFolderEditor"
  | "saveCustomCommand"
  | "savePhrase"
  | "openWith"
  | "openTerminal"
  | "addQuickAccess"
  | "removeQuickAccess"
  | "runAsAdmin"
  | "runAsUser"
  | "openShortcutTargetParent"
  | "deletePath"
  | "hideResult"
  | "hidePathPrefix"
  | "todoComplete"
  | "todoSnooze"
  | "todoEditTime"
  | "todoEditText"
  | "todoDelete"
  | "markDelete"
  | "markEdit";

export type ResultContextAction = {
  id: ResultContextActionId;
  title: string;
  subtitle: string;
  danger?: boolean;
};

export type ResultContextSession = {
  result: SearchResult;
  actions: ResultContextAction[];
  filter: string;
};

export type ErrorScope =
  | "快捷键"
  | "Everything"
  | "AI"
  | "配置"
  | "搜索"
  | "系统"
  | "划词"
  | "待办"
  | "更新";

export type AppError = {
  scope: ErrorScope;
  title: string;
  message: string;
  detail?: string;
};

export type CarryInSnapshot = {
  result: SearchResult;
  query: string;
  capturedAt: number;
  source: "search" | "slashBoard";
};

export type SettingsReturnSnapshot = {
  query: string;
  selectedIndex: number;
  contextSession: ResultContextSession | null;
  slashBoardScope: SlashBoardScope;
};

export type ActionNoticeAction =
  | {
      id: "openSettings";
      label: string;
      section: SettingsSection;
      focusId?: SettingsFocusTarget;
      aiTab?: "providers" | "assistants";
    }
  | {
      id: "undoExclusion";
      label: string;
      ruleId: string;
      resultTitle: string;
      expectedMatchType: StoredExclusionMatchType;
      expectedPattern: string;
    }
  | {
      id: "undoExclusionRuleDelete";
      label: string;
      rule: ExclusionRule;
    }
  | {
      id: "restoreExclusionRuleDraft";
      label: string;
      draft: ExclusionRuleDraft;
      expectedDraft: ExclusionRuleDraft;
    }
  | {
      id: "undoCustomCommand";
      label: string;
      commandId: string;
      commandName: string;
      previousCommand: CustomCommand | null;
      expectedCommand: CustomCommand;
    }
  | {
      id: "undoCustomCommandDelete";
      label: string;
      command: CustomCommand;
    }
  | {
      id: "restoreCustomCommandDraft";
      label: string;
      draft: CustomCommandDraft;
      expectedDraft: CustomCommandDraft;
    }
  | {
      id: "undoPhrase";
      label: string;
      phraseId: string;
      phraseTitle: string;
      previousPhrase: Phrase | null;
      expectedPhrase: Phrase;
    }
  | {
      id: "undoPhraseDelete";
      label: string;
      phrase: Phrase;
    }
  | {
      id: "restorePhraseDraft";
      label: string;
      draft: PhraseDraft;
      expectedDraft: PhraseDraft;
    }
  | {
      id: "undoWebSearchTemplateDelete";
      label: string;
      template: WebSearchTemplate;
    }
  | {
      id: "restoreEverythingPath";
      label: string;
      path: string;
      expectedPath: string;
    }
  | {
      id: "restoreEverythingSearchOptions";
      label: string;
      options: EverythingSearchOptions;
      expectedOptions: EverythingSearchOptions;
    }
  | {
      id: "restoreEditorPaths";
      label: string;
      filePath: string;
      folderPath: string;
      expectedFilePath: string;
      expectedFolderPath: string;
    }
  | {
      id: "restoreImportPath";
      label: string;
      path: string;
      expectedPath: string;
    }
  | {
      id: "restoreSearchSources";
      label: string;
      sources: SearchSourceSettings;
      expectedSources: SearchSourceSettings;
    }
  | {
      id: "restoreSearchWeights";
      label: string;
      weights: SearchWeightSettings;
      expectedWeights: SearchWeightSettings;
    }
  | {
      id: "restoreSmartRankingEnabled";
      label: string;
      enabled: boolean;
      expectedEnabled: boolean;
    }
  | {
      id: "restoreSelectionEnabled";
      label: string;
      enabled: boolean;
      expectedEnabled: boolean;
    }
  | {
      id: "restoreSelectionMarkLimit";
      label: string;
      limit: number;
      expectedLimit: number;
    }
  | {
      id: "restoreDoubleAltEnabled";
      label: string;
      enabled: boolean;
      expectedEnabled: boolean;
    }
  | {
      id: "restoreStartupEnabled";
      label: string;
      enabled: boolean;
      expectedEnabled: boolean;
    }
  | {
      id: "restoreLanguageOption";
      label: string;
      option: LanguageOption;
      expectedOption: LanguageOption;
    }
  | {
      id: "restoreIncludePrereleaseUpdates";
      label: string;
      enabled: boolean;
      expectedEnabled: boolean;
    }
  | {
      id: "restoreDismissedUpdateTag";
      label: string;
      tag: string | null;
      expectedTag: string;
    }
  | {
      id: "restorePasswordOptions";
      label: string;
      options: PasswordOptions;
      expectedOptions: PasswordOptions;
    }
  | {
      id: "restoreShortcut";
      label: string;
      target: ShortcutRecorderTarget;
      shortcut: string;
      expectedShortcut: string;
    }
  | {
      id: "restoreAiPromptDraft";
      label: string;
      assistantId: string | null;
      prompt: string;
      expectedPrompt: string;
    }
  | {
      id: "restoreAiAssistantIconDraft";
      label: string;
      assistantId: string | null;
      icon: string;
      expectedIcon: string;
    }
  | {
      id: "restoreAiAssistantDraft";
      label: string;
      draft: AiAssistantDraft;
      expectedDraft: AiAssistantDraft;
      selectedAssistantId: string | null;
      expectedSelectedAssistantId: string | null;
    }
  | {
      id: "restoreAiProviderDraft";
      label: string;
      draft: AiProviderDraft;
      expectedDraft: AiProviderDraft;
      selectedProviderId: string | null;
      expectedSelectedProviderId: string | null;
    }
  | {
      id: "restoreAiProviderDraftFields";
      label: string;
      providerId: string | null;
      name: string;
      baseUrl: string;
      expectedName: string;
      expectedBaseUrl: string;
    }
  | {
      id: "restoreAiProviderApiKeyDraft";
      label: string;
      providerId: string | null;
      apiKey: string;
      expectedApiKey: string;
    }
  | {
      id: "restoreCustomAiPromptTemplates";
      label: string;
      templates: CustomAiPromptTemplate[];
      expectedTemplates: CustomAiPromptTemplate[];
    }
  | {
      id: "restoreWebSearchTemplateDraft";
      label: string;
      previousDraft: WebSearchTemplateDraft;
      expectedDraft: WebSearchTemplateDraft;
      previousCandidates: WebSearchUrlTemplateCandidate[];
      expectedCandidates: WebSearchUrlTemplateCandidate[];
    }
  | {
      id: "restoreToolMenuAlias";
      label: string;
      alias: string;
      expectedAlias: string;
    }
  | {
      id: "restoreSlashBoardScopeSettings";
      label: string;
      settings: SlashBoardScopeSetting[];
      expectedSettings: SlashBoardScopeSetting[];
    }
  | {
      id: "restoreAiProviderModelEnabled";
      label: string;
      providerId: string;
      modelName: string;
      enabled: boolean;
      expectedEnabled: boolean;
    }
  | {
      id: "restoreManualAiProviderModel";
      label: string;
      previousModel: AiProviderModel | null;
      expectedModel: AiProviderModel;
    }
  | {
      id: "restoreAiAssistantModelBinding";
      label: string;
      assistantId: string;
      assistantName: string;
      providerId: string;
      modelName: string;
      expectedProviderId: string;
      expectedModelName: string;
    }
  | {
      id: "restoreSelectionActionVisibility";
      label: string;
      assistantId: string;
      showInSelection: boolean;
      expectedShowInSelection: boolean;
    }
  | {
      id: "restoreSelectionActionLabel";
      label: string;
      assistantId: string;
      selectionLabel: string;
      expectedSelectionLabel: string;
    }
  | {
      id: "restoreAiProviderOrder";
      label: string;
      previousOrder: string[];
      expectedOrder: string[];
    }
  | {
      id: "restoreAiAssistantOrder";
      label: string;
      previousOrder: string[];
      expectedOrder: string[];
    }
  | {
      id: "restoreSelectionActionOrder";
      label: string;
      previousOrder: string[];
      expectedOrder: string[];
    };

export type ActionNotice = {
  message: string;
  actions?: ActionNoticeAction[];
};

export type NumericStepperPreset = {
  label: string;
  value: number;
};

export type ShortcutRecorderTarget = "launcher" | "ai";

export type PathInputAccept = "any" | "path" | "program" | "json" | "url";

export type PathInputAction = {
  id: string;
  label: string;
  onClick: () => void | Promise<void>;
};

export type PathInputCarryIn = {
  value: string | null;
  label: string;
  detail: string;
  disabledReason?: string;
};

export type DroppedPathCandidate = {
  value: string;
  title?: string;
  kind?: ResultKind;
};

export type TemplatePickerAction = {
  id: string;
  label: string;
  title?: string;
  className?: string;
  disabled?: boolean;
  pinned?: boolean;
  remember?: boolean;
  group?: "custom";
  onClick: () => void | Promise<void>;
};

export type SettingsEmptyAction = {
  id: string;
  label: string;
  title?: string;
  disabled?: boolean;
  onClick: () => void | Promise<void>;
};

export type SettingsAction = {
  id: string;
  label: string;
  title?: string;
  className?: string;
  disabled?: boolean;
  focusId?: string;
  onClick: () => void | Promise<void>;
};

export type SettingsGroup = "core" | "ai" | "entries" | "system";

export type NavMove = "up" | "down" | "pageUp" | "pageDown" | "home" | "end";

export type SelectionActionSession = {
  conversationId: string | null;
  messages: AiMessage[];
  input: string;
  error: string | null;
};

export type SelectionViewMode = "picker" | "todoTime" | "result";
