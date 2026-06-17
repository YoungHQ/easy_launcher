import type { Dispatch, KeyboardEvent as ReactKeyboardEvent, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_WEB_SEARCH_URL_TEMPLATE } from "../constants/appConstants";
import type {
  ActionNoticeAction,
  ErrorScope,
  ResultAlias,
  SearchResult,
  SettingsFocusTarget,
  WebSearchTemplate,
  WebSearchTemplateDraft,
  WebSearchTemplatePreset,
  WebSearchUrlTemplateCandidate,
} from "../types";
import { webSearchKeywordConflictSources } from "../utils/conflictUtils";
import { webSearchTemplateToDraft } from "../utils/converters";
import {
  webSearchTemplateDraftEqual,
  webSearchUrlCandidatesEqual,
} from "../utils/equality";
import {
  firstClipboardToken,
  webSearchTemplateCandidatesFromUrl,
} from "../utils/urlUtils";
import { isUrlLike } from "../utils/validators";

type UseWebSearchTemplateActionsOptions = {
  query: string;
  resultAliases: ResultAlias[];
  toolMenuAlias: string;
  webSearchTemplates: WebSearchTemplate[];
  webSearchTemplatePresets: WebSearchTemplatePreset[];
  webSearchTemplateDraft: WebSearchTemplateDraft;
  webSearchUrlCandidates: WebSearchUrlTemplateCandidate[];
  setWebSearchTemplates: Dispatch<SetStateAction<WebSearchTemplate[]>>;
  setWebSearchTemplateDraft: Dispatch<SetStateAction<WebSearchTemplateDraft>>;
  setWebSearchUrlCandidates: Dispatch<SetStateAction<WebSearchUrlTemplateCandidate[]>>;
  invokeSearchWithRecents: (searchQuery: string) => Promise<SearchResult[] | null>;
  invokeWithError: <T>(
    scope: ErrorScope,
    errorTitle: string,
    fn: () => Promise<T>,
  ) => Promise<T | null>;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setActionMessage: (message: string) => void;
  setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
  focusSettingsTarget: (focusId: SettingsFocusTarget | null) => void;
};

export function useWebSearchTemplateActions({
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
}: UseWebSearchTemplateActionsOptions) {
  const webSearchKeywordConflicts = webSearchKeywordConflictSources(
    webSearchTemplateDraft,
    resultAliases,
    webSearchTemplates,
    toolMenuAlias,
  );
  const webSearchKeywordHasBlockingConflict = webSearchKeywordConflicts.some(
    (conflict) => conflict.blocking,
  );
  const editingWebSearchTemplate = webSearchTemplateDraft.id
    ? webSearchTemplates.find((template) => template.id === webSearchTemplateDraft.id) ?? null
    : null;
  const webSearchTemplateDraftHasContent = Boolean(
    webSearchTemplateDraft.keyword.trim() ||
      webSearchTemplateDraft.name.trim() ||
      webSearchTemplateDraft.urlTemplate.trim() !== DEFAULT_WEB_SEARCH_URL_TEMPLATE,
  );
  const webSearchTemplateDraftChanged = webSearchTemplateDraft.id
    ? !editingWebSearchTemplate ||
      !webSearchTemplateDraftEqual(
        webSearchTemplateDraft,
        webSearchTemplateToDraft(editingWebSearchTemplate),
      )
    : webSearchTemplateDraftHasContent;
  const webSearchTemplateDraftStatus = webSearchTemplateDraft.id
    ? webSearchTemplateDraftChanged
      ? "已修改，Enter 保存，Esc 放弃"
      : "正在编辑，尚未修改"
    : webSearchTemplateDraftHasContent
      ? "未保存，Enter 保存，Esc 放弃"
      : "";

  function resetWebSearchTemplateDraft(message?: string) {
    setWebSearchTemplateDraft({
      keyword: "",
      name: "",
      urlTemplate: DEFAULT_WEB_SEARCH_URL_TEMPLATE,
    });
    setWebSearchUrlCandidates([]);
    if (message) {
      setActionMessage(message);
    }
  }

  function applyWebSearchTemplateDraftWithUndo(
    nextDraft: WebSearchTemplateDraft,
    message: string,
    nextCandidates: WebSearchUrlTemplateCandidate[] = [],
  ) {
    const previousDraft = webSearchTemplateDraft;
    const previousCandidates = webSearchUrlCandidates;
    setWebSearchTemplateDraft(nextDraft);
    setWebSearchUrlCandidates(nextCandidates);
    if (
      webSearchTemplateDraftEqual(previousDraft, nextDraft) &&
      webSearchUrlCandidatesEqual(previousCandidates, nextCandidates)
    ) {
      setActionMessage(message);
      return;
    }

    setActionMessageWithActions(message, [
      {
        id: "restoreWebSearchTemplateDraft",
        label: "撤销",
        previousDraft,
        expectedDraft: nextDraft,
        previousCandidates,
        expectedCandidates: nextCandidates,
      },
    ]);
  }

  async function saveWebSearchTemplate() {
    if (
      !webSearchTemplateDraft.keyword.trim() ||
      !webSearchTemplateDraft.name.trim() ||
      !webSearchTemplateDraft.urlTemplate.trim()
    ) {
      showError("配置", "网页搜索关键词、名称和模板不能为空");
      return;
    }

    const blockingConflict = webSearchKeywordConflictSources(
      webSearchTemplateDraft,
      resultAliases,
      webSearchTemplates,
      toolMenuAlias,
      { includeEmpty: true },
    ).find((conflict) => conflict.blocking);
    if (blockingConflict) {
      showError("配置", blockingConflict.message);
      return;
    }

    await invokeWithError("配置", "网页搜索模板保存失败", async () => {
      await invoke<WebSearchTemplate>("save_web_search_template", {
        input: webSearchTemplateDraft,
      });
      const loadedWebSearchTemplates = await invoke<WebSearchTemplate[]>(
        "list_web_search_templates",
      );
      const response = await invokeSearchWithRecents(query);
      setWebSearchTemplates(loadedWebSearchTemplates);
      if (response !== null) {
        setSearchResults(response);
      }
      setWebSearchTemplateDraft({
        keyword: "",
        name: "",
        urlTemplate: DEFAULT_WEB_SEARCH_URL_TEMPLATE,
      });
      setWebSearchUrlCandidates([]);
      setActionMessage("网页搜索模板已保存");
      clearError();
    });
  }

  function startCustomWebSearchTemplateFromPicker() {
    applyWebSearchTemplateDraftWithUndo(
      {
        keyword: "",
        name: "",
        urlTemplate: DEFAULT_WEB_SEARCH_URL_TEMPLATE,
      },
      "已准备新建自定义网页搜索模板",
    );
    focusSettingsTarget("webSearchKeyword");
  }

  function editWebSearchTemplate(template: WebSearchTemplate) {
    applyWebSearchTemplateDraftWithUndo(
      webSearchTemplateToDraft(template),
      `正在编辑：${template.name}`,
    );
  }

  function manageCustomWebSearchTemplatesFromPicker() {
    const template =
      webSearchTemplates.find((item) => item.id === webSearchTemplateDraft.id) ??
      webSearchTemplates[0];
    if (!template) {
      startCustomWebSearchTemplateFromPicker();
      return;
    }

    editWebSearchTemplate(template);
    focusSettingsTarget("webSearchKeyword");
  }

  function applyWebSearchTemplatePreset(preset: WebSearchTemplatePreset) {
    const existingTemplate = webSearchTemplates.find(
      (template) => template.keyword.toLowerCase() === preset.keyword.toLowerCase(),
    );
    const nextDraft = {
      id: existingTemplate?.id,
      keyword: preset.keyword,
      name: preset.name,
      urlTemplate: preset.urlTemplate,
    };
    applyWebSearchTemplateDraftWithUndo(
      nextDraft,
      existingTemplate
        ? `模板已填入：${preset.label}，保存后会更新已有关键词 ${preset.keyword}`
        : `模板已填入：${preset.label}`,
    );
  }

  function restoreDefaultWebSearchTemplate() {
    const preset =
      webSearchTemplatePresets.find(
        (item) =>
          item.keyword.toLowerCase() === webSearchTemplateDraft.keyword.trim().toLowerCase(),
      ) ?? webSearchTemplatePresets[0];
    const existingTemplate = webSearchTemplates.find(
      (template) => template.keyword.toLowerCase() === preset.keyword.toLowerCase(),
    );
    applyWebSearchTemplateDraftWithUndo(
      {
        id: existingTemplate?.id,
        keyword: preset.keyword,
        name: preset.name,
        urlTemplate: preset.urlTemplate,
      },
      `网页模板已恢复默认：${preset.label}`,
    );
  }

  async function createWebSearchTemplateFromClipboardUrl() {
    try {
      const text = await navigator.clipboard.readText();
      const url = firstClipboardToken(text);
      if (!url || !isUrlLike(url)) {
        showError("配置", "剪贴板内容不是可用搜索 URL");
        return;
      }

      const candidates = webSearchTemplateCandidatesFromUrl(url);
      if (candidates.length === 0) {
        showError("配置", "搜索 URL 中没有可替换的查询参数");
        return;
      }

      applyWebSearchTemplateDraftWithUndo(
        webSearchTemplateDraft,
        candidates.length === 1
          ? "已识别 1 个查询参数，点击候选填入模板"
          : `已识别 ${candidates.length} 个查询参数，选择要替换为 {query} 的参数`,
        candidates,
      );
      clearError();
    } catch (error) {
      showError("配置", "剪贴板读取失败", error);
    }
  }

  function applyWebSearchUrlCandidate(candidate: WebSearchUrlTemplateCandidate) {
    const current = webSearchTemplateDraft;
    const keyword = current.keyword.trim() || candidate.keyword;
    const existingTemplate = webSearchTemplates.find(
      (template) => template.keyword.trim().toLowerCase() === keyword.toLowerCase(),
    );
    applyWebSearchTemplateDraftWithUndo(
      {
        id: current.id ?? existingTemplate?.id,
        keyword,
        name: current.name.trim() || candidate.name,
        urlTemplate: candidate.urlTemplate,
      },
      `已填入 URL 模板：${candidate.paramName} -> {query}`,
    );
  }

  function handleWebSearchTemplateKeyDown(
    event: ReactKeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key === "Enter") {
      event.preventDefault();
      void saveWebSearchTemplate();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      resetWebSearchTemplateDraft("已放弃网页模板编辑");
    }
  }

  async function deleteWebSearchTemplate(template: WebSearchTemplate) {
    await invokeWithError("配置", `网页搜索模板删除失败：${template.name}`, async () => {
      await invoke("delete_web_search_template", { id: template.id });
      const loadedWebSearchTemplates = await invoke<WebSearchTemplate[]>(
        "list_web_search_templates",
      );
      const response = await invokeSearchWithRecents(query);
      setWebSearchTemplates(loadedWebSearchTemplates);
      if (response !== null) {
        setSearchResults(response);
      }
      if (webSearchTemplateDraft.id === template.id) {
        resetWebSearchTemplateDraft();
      }
      setActionMessageWithActions(`已删除：${template.name}`, [
        {
          id: "undoWebSearchTemplateDelete",
          label: "撤销",
          template,
        },
      ]);
      clearError();
    });
  }

  return {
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
  };
}
