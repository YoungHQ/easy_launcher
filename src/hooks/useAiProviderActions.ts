import type { Dispatch, KeyboardEvent as ReactKeyboardEvent, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  ActionNoticeAction,
  AiProvider,
  AiProviderDraft,
  AiProviderTemplate,
  ErrorScope,
} from "../types";
import { inferProviderName } from "../utils/aiUtils";
import { providerToDraft } from "../utils/converters";
import { aiProviderDraftEqual } from "../utils/equality";
import { mergeAiProviders } from "../utils/mergers";
import { createOrderSavedNotice } from "../utils/orderNoticeUtils";
import { firstClipboardToken, previewText } from "../utils/urlUtils";
import { isUrlLike } from "../utils/validators";

type UseAiProviderActionsOptions = {
  selectedAiAssistantId: string | null;
  selectedAiProvider: AiProvider | null;
  selectedAiProviderId: string | null;
  aiProviders: AiProvider[];
  aiProviderDraft: AiProviderDraft;
  aiProviderNameSuggestion: { name: string; detail: string } | null;
  aiProviderSettingsRows: AiProvider[];
  aiProviderTestError: string | null;
  setAiProviders: Dispatch<SetStateAction<AiProvider[]>>;
  setAiProviderDraft: Dispatch<SetStateAction<AiProviderDraft>>;
  setSelectedAiProviderId: Dispatch<SetStateAction<string | null>>;
  setAiModelSearch: Dispatch<SetStateAction<string>>;
  setManualAiModelName: Dispatch<SetStateAction<string>>;
  setAiProviderTestError: Dispatch<SetStateAction<string | null>>;
  setLastTestedAiProviderId: Dispatch<SetStateAction<string | null>>;
  loadAiData: (nextAssistantId?: string | null, nextProviderId?: string | null) => Promise<void>;
  invokeWithError: <T>(
    scope: ErrorScope,
    title: string,
    operation: () => Promise<T>,
  ) => Promise<T | null>;
  setActionMessage: (message: string) => void;
  setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useAiProviderActions({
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
}: UseAiProviderActionsOptions) {
  function setAiProviderOrderSavedNotice(
    successMessage: string,
    previousRows: AiProvider[],
    nextRows: AiProvider[],
    undo = true,
  ) {
    createOrderSavedNotice(
      {
        successMessage,
        previousItems: previousRows,
        nextItems: nextRows,
        getId: (provider) => provider.id,
        undoActionId: "restoreAiProviderOrder",
        undo,
      },
      { setActionMessage, setActionMessageWithActions },
    );
  }

  async function saveAiProviderOrder(
    nextRows: AiProvider[],
    successMessage = "供应商顺序已保存",
    options: { undo?: boolean } = {},
  ) {
    const previousRows = aiProviderSettingsRows;
    const changedRows = nextRows.filter((row) => {
      const currentRow = previousRows.find((item) => item.id === row.id);
      return !currentRow || currentRow.sortOrder !== row.sortOrder;
    });
    if (changedRows.length === 0) {
      setAiProviderOrderSavedNotice(
        successMessage,
        previousRows,
        nextRows,
        options.undo !== false,
      );
      clearError();
      return;
    }

    await invokeWithError("AI", "供应商排序保存失败", async () => {
      const updatedRows: AiProvider[] = [];
      for (const row of changedRows) {
        updatedRows.push(
          await invoke<AiProvider>("save_ai_provider", {
            input: providerToDraft(row),
          }),
        );
      }
      setAiProviders((current) => mergeAiProviders(current, updatedRows));
      setAiProviderDraft((current) => {
        const updated = current.id
          ? updatedRows.find((provider) => provider.id === current.id)
          : null;
        return updated ? { ...current, sortOrder: updated.sortOrder } : current;
      });
      setAiProviderOrderSavedNotice(
        successMessage,
        previousRows,
        nextRows,
        options.undo !== false,
      );
      clearError();
    });
  }

  async function saveAiProvider() {
    return await invokeWithError("AI", "供应商保存失败", async () => {
      const provider = await invoke<AiProvider>("save_ai_provider", {
        input: {
          ...aiProviderDraft,
          providerType: "openai_compatible" as const,
          name:
            aiProviderDraft.name.trim() ||
            inferProviderName(aiProviderDraft.baseUrl) ||
            "OpenAI 兼容接口",
          baseUrl: aiProviderDraft.baseUrl.trim(),
          apiKey: aiProviderDraft.apiKey.trim(),
        },
      });
      setSelectedAiProviderId(provider.id);
      setAiProviderDraft(providerToDraft(provider));
      setAiProviderTestError(null);
      setLastTestedAiProviderId(null);
      await loadAiData(selectedAiAssistantId, provider.id);
      setActionMessage(`供应商已保存：${provider.name}`);
      clearError();
      return provider;
    });
  }

  async function pasteAiApiKeyFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showError("AI", "剪贴板没有可用文本");
        return;
      }
      const previousApiKey = aiProviderDraft.apiKey;
      const nextApiKey = text.trim();
      const providerId = aiProviderDraft.id ?? null;
      setAiProviderDraft((current) => ({ ...current, apiKey: nextApiKey }));
      setAiProviderTestError(null);
      setLastTestedAiProviderId(null);
      if (previousApiKey === nextApiKey) {
        setActionMessage("API Key 已从剪贴板填入");
      } else {
        setActionMessageWithActions("API Key 已从剪贴板填入", [
          {
            id: "restoreAiProviderApiKeyDraft",
            label: "撤销",
            providerId,
            apiKey: previousApiKey,
            expectedApiKey: nextApiKey,
          },
        ]);
      }
      clearError();
    } catch (error) {
      showError("AI", "剪贴板读取失败", error);
    }
  }

  function applyAiProviderTemplate(template: AiProviderTemplate) {
    applyAiProviderDraftFieldsWithUndo(
      {
        name: aiProviderDraft.name.trim() || template.name,
        baseUrl: template.baseUrl,
      },
      `供应商模板已填入：${template.label}`,
    );
  }

  function applyAiProviderDraftFieldsWithUndo(
    nextFields: { name?: string; baseUrl?: string },
    message: string,
  ) {
    const previousName = aiProviderDraft.name;
    const previousBaseUrl = aiProviderDraft.baseUrl;
    const nextName = nextFields.name ?? previousName;
    const nextBaseUrl = nextFields.baseUrl ?? previousBaseUrl;
    const providerId = aiProviderDraft.id ?? null;
    setAiProviderDraft((current) => ({
      ...current,
      name: nextName,
      baseUrl: nextBaseUrl,
    }));
    setAiProviderTestError(null);
    setLastTestedAiProviderId(null);
    if (previousName === nextName && previousBaseUrl === nextBaseUrl) {
      setActionMessage(message);
      clearError();
      return;
    }

    setActionMessageWithActions(message, [
      {
        id: "restoreAiProviderDraftFields",
        label: "撤销",
        providerId,
        name: previousName,
        baseUrl: previousBaseUrl,
        expectedName: nextName,
        expectedBaseUrl: nextBaseUrl,
      },
    ]);
    clearError();
  }

  async function pasteAiBaseUrlFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      const url = firstClipboardToken(text);
      if (!url || !isUrlLike(url)) {
        showError("AI", "剪贴板内容不是可用 Base URL");
        return;
      }

      applyAiProviderDraftFieldsWithUndo(
        { baseUrl: url },
        `Base URL 已从剪贴板填入：${previewText(url, 60)}`,
      );
    } catch (error) {
      showError("AI", "剪贴板读取失败", error);
    }
  }

  function applyAiProviderNameSuggestion() {
    if (!aiProviderNameSuggestion) {
      return;
    }
    applyAiProviderDraftFieldsWithUndo(
      { name: aiProviderNameSuggestion.name },
      `供应商名称已填入：${aiProviderNameSuggestion.name}`,
    );
  }

  function resetAiProviderDraft(message = "已放弃供应商编辑") {
    if (selectedAiProvider) {
      setAiProviderDraft(providerToDraft(selectedAiProvider));
    } else {
      setAiProviderDraft({
        name: "",
        providerType: "openai_compatible",
        baseUrl: "",
        apiKey: "",
        enabled: true,
        sortOrder: aiProviders.length,
      });
    }

    setAiProviderTestError(null);
    setLastTestedAiProviderId(null);
    setActionMessage(message);
  }

  function handleAiProviderFieldKeyDown(
    event: ReactKeyboardEvent<HTMLInputElement>,
  ) {
    if (event.nativeEvent.isComposing) {
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      void saveAiProvider();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      resetAiProviderDraft();
    }
  }

  function applyAiProviderDraftWithUndo(
    nextDraft: AiProviderDraft,
    message: string,
    nextSelectedProviderId = selectedAiProviderId,
  ) {
    const previousDraft = aiProviderDraft;
    const previousSelectedProviderId = selectedAiProviderId;
    setAiProviderDraft(nextDraft);
    setSelectedAiProviderId(nextSelectedProviderId);
    setAiModelSearch("");
    setManualAiModelName("");
    setAiProviderTestError(null);
    setLastTestedAiProviderId(null);
    if (
      aiProviderDraftEqual(previousDraft, nextDraft) &&
      previousSelectedProviderId === nextSelectedProviderId
    ) {
      setActionMessage(message);
      clearError();
      return;
    }

    setActionMessageWithActions(message, [
      {
        id: "restoreAiProviderDraft",
        label: "撤销",
        draft: previousDraft,
        expectedDraft: nextDraft,
        selectedProviderId: previousSelectedProviderId,
        expectedSelectedProviderId: nextSelectedProviderId,
      },
    ]);
    clearError();
  }

  function editAiProvider(provider: AiProvider) {
    applyAiProviderDraftWithUndo(
      providerToDraft(provider),
      `正在编辑供应商：${provider.name}`,
      provider.id,
    );
  }

  function newAiProviderDraft() {
    applyAiProviderDraftWithUndo(
      {
        name: "",
        providerType: "openai_compatible",
        baseUrl: "",
        apiKey: "",
        enabled: true,
        sortOrder: aiProviders.length,
      },
      "已准备新建供应商",
      null,
    );
  }

  async function deleteAiProvider(id: string) {
    if (!window.confirm("删除这个供应商及其模型？")) {
      return;
    }
    await invokeWithError("AI", "供应商删除失败", async () => {
      await invoke("delete_ai_provider", { id });
      await loadAiData(selectedAiAssistantId);
      setActionMessage("供应商已删除");
      clearError();
    });
  }

  async function copyAiProviderTestError() {
    if (!aiProviderTestError) {
      showError("AI", "没有可复制的测试错误");
      return;
    }

    try {
      await navigator.clipboard.writeText(aiProviderTestError);
      setActionMessage("已复制测试错误");
      clearError();
    } catch (error) {
      showError("AI", "复制测试错误失败", error);
    }
  }

  return {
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
  };
}
