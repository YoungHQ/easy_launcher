import type { Dispatch, KeyboardEvent as ReactKeyboardEvent, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  ActionNoticeAction,
  AiAssistant,
  AiAssistantDraft,
  AiAssistantIconPreset,
  AiPromptTemplate,
  AiSettingsTab,
  CustomAiPromptTemplate,
  ErrorScope,
} from "../types";
import type { DisplayLanguage } from "../i18n/language";
import {
  CUSTOM_AI_PROMPT_TEMPLATES_SETTING_KEY,
  CUSTOM_AI_PROMPT_TEMPLATE_LIMIT,
  AI_PROMPT_TEMPLATE_PROMPT_MAX_CHARS,
  defaultAiPromptByAssistantId,
} from "../constants/appConstants";
import { assistantIconLabel, parseModelBindingValue } from "../utils/aiUtils";
import {
  customAiPromptTemplateId,
  customAiPromptTemplatesEqual,
  parseCustomAiPromptTemplates,
  serializeCustomAiPromptTemplates,
  uniqueCustomAiPromptTemplateLabel,
} from "../utils/aiTemplateUtils";
import { assistantToDraft } from "../utils/converters";
import { aiAssistantDraftExactEqual } from "../utils/equality";
import { mergeAiAssistants } from "../utils/mergers";
import { createOrderSavedNotice } from "../utils/orderNoticeUtils";

type UndoOptions = {
  undo?: boolean;
};

type ModelBinding = {
  value: string;
};

type UseAiAssistantActionsOptions = {
  selectedAiAssistantId: string | null;
  selectedAssistantModelBinding: string;
  aiAssistants: AiAssistant[];
  aiAssistantDraft: AiAssistantDraft;
  aiAssistantSettingsRows: AiAssistant[];
  enabledAiModelBindings: ModelBinding[];
  customAiPromptTemplates: CustomAiPromptTemplate[];
  displayLanguage: DisplayLanguage;
  setAiAssistants: Dispatch<SetStateAction<AiAssistant[]>>;
  setAiAssistantDraft: Dispatch<SetStateAction<AiAssistantDraft>>;
  setSelectedAiAssistantId: Dispatch<SetStateAction<string | null>>;
  setCustomAiPromptTemplates: Dispatch<SetStateAction<CustomAiPromptTemplate[]>>;
  setActiveAiSettingsTab: Dispatch<SetStateAction<AiSettingsTab>>;
  loadAiData: (nextAssistantId?: string | null, nextProviderId?: string | null) => Promise<void>;
  ensureAiModelProfileForBinding: (providerId: string, modelName: string) => Promise<string>;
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

export function useAiAssistantActions({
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
}: UseAiAssistantActionsOptions) {
  async function saveAiAssistant() {
    await invokeWithError("AI", "助手保存失败", async () => {
      const binding = parseModelBindingValue(selectedAssistantModelBinding);
      if (!binding) {
        showError("AI", "请先在 AI / 供应商模型 中启用至少一个模型");
        return;
      }
      const profileId = await ensureAiModelProfileForBinding(binding.providerId, binding.modelName);
      const input = {
        ...aiAssistantDraft,
        modelProfileId: profileId,
      };
      const assistant = await invoke<AiAssistant>("save_ai_assistant", { input });
      setSelectedAiAssistantId(assistant.id);
      setActionMessage(`助手已保存：${assistant.name}`);
      await loadAiData(assistant.id);
      clearError();
    });
  }

  function applyAiAssistantDraftWithUndo(
    nextDraft: AiAssistantDraft,
    message: string,
    nextSelectedAssistantId = selectedAiAssistantId,
  ) {
    const previousDraft = aiAssistantDraft;
    const previousSelectedAssistantId = selectedAiAssistantId;
    setAiAssistantDraft(nextDraft);
    setSelectedAiAssistantId(nextSelectedAssistantId);
    if (
      aiAssistantDraftExactEqual(previousDraft, nextDraft) &&
      previousSelectedAssistantId === nextSelectedAssistantId
    ) {
      setActionMessage(message);
      clearError();
      return;
    }

    setActionMessageWithActions(message, [
      {
        id: "restoreAiAssistantDraft",
        label: "撤销",
        draft: previousDraft,
        expectedDraft: nextDraft,
        selectedAssistantId: previousSelectedAssistantId,
        expectedSelectedAssistantId: nextSelectedAssistantId,
      },
    ]);
    clearError();
  }

  function editAiAssistant(assistant: AiAssistant) {
    applyAiAssistantDraftWithUndo(
      assistantToDraft(assistant),
      `正在编辑助手：${assistant.name}`,
      assistant.id,
    );
    setActiveAiSettingsTab("assistants");
  }

  function newAiAssistantDraft() {
    const firstBinding = enabledAiModelBindings[0]?.value ?? "";
    applyAiAssistantDraftWithUndo(
      {
        name: "新助手",
        icon: "ai",
        description: "",
        modelProfileId: firstBinding,
        systemPrompt: "",
        enabled: true,
        sortOrder: aiAssistants.length,
      },
      "已准备新建助手",
    );
    setActiveAiSettingsTab("assistants");
  }

  function applyAiPromptDraftWithUndo(nextPrompt: string, message: string) {
    const previousPrompt = aiAssistantDraft.systemPrompt;
    const assistantId = aiAssistantDraft.id ?? null;
    setAiAssistantDraft((current) => ({ ...current, systemPrompt: nextPrompt }));
    if (previousPrompt === nextPrompt) {
      setActionMessage(message);
      return;
    }

    setActionMessageWithActions(message, [
      {
        id: "restoreAiPromptDraft",
        label: "撤销",
        assistantId,
        prompt: previousPrompt,
        expectedPrompt: nextPrompt,
      },
    ]);
  }

  function applyAiPromptTemplate(template: AiPromptTemplate) {
    applyAiPromptDraftWithUndo(template.prompt, `提示词模板已填入：${template.label}`);
  }

  async function saveCustomAiPromptTemplates(
    nextTemplates: CustomAiPromptTemplate[],
    successMessage: string,
    options: { undo?: boolean; previousTemplates?: CustomAiPromptTemplate[] } = {},
  ) {
    const normalizedTemplates = parseCustomAiPromptTemplates(
      serializeCustomAiPromptTemplates(nextTemplates),
    );
    const previousTemplates = options.previousTemplates ?? customAiPromptTemplates;
    await invokeWithError("AI", "自定义提示词模板保存失败", async () => {
      await invoke("set_setting", {
        key: CUSTOM_AI_PROMPT_TEMPLATES_SETTING_KEY,
        value: serializeCustomAiPromptTemplates(normalizedTemplates),
      });
      setCustomAiPromptTemplates(normalizedTemplates);
      if (
        options.undo === false ||
        customAiPromptTemplatesEqual(previousTemplates, normalizedTemplates)
      ) {
        setActionMessage(successMessage);
      } else {
        setActionMessageWithActions(successMessage, [
          {
            id: "restoreCustomAiPromptTemplates",
            label: "撤销",
            templates: previousTemplates,
            expectedTemplates: normalizedTemplates,
          },
        ]);
      }
      clearError();
    });
  }

  async function saveCurrentAiPromptAsCustomTemplate() {
    const prompt = aiAssistantDraft.systemPrompt.trim();
    if (!prompt) {
      showError("AI", "当前提示词为空，无法保存为模板");
      return;
    }

    const existingTemplate = customAiPromptTemplates.find(
      (template) => template.prompt.trim() === prompt,
    );
    if (existingTemplate) {
      setActionMessage(`自定义模板已存在：${existingTemplate.label}`);
      return;
    }

    const label = uniqueCustomAiPromptTemplateLabel(
      `${aiAssistantDraft.name.trim() || "自定义"}模板`,
      customAiPromptTemplates,
    );
    const nextTemplates = [
      {
        id: customAiPromptTemplateId(),
        label,
        prompt: prompt.slice(0, AI_PROMPT_TEMPLATE_PROMPT_MAX_CHARS),
      },
      ...customAiPromptTemplates,
    ].slice(0, CUSTOM_AI_PROMPT_TEMPLATE_LIMIT);

    await saveCustomAiPromptTemplates(nextTemplates, `已保存自定义提示词模板：${label}`);
  }

  async function clearCustomAiPromptTemplates() {
    if (customAiPromptTemplates.length === 0) {
      setActionMessage("没有自定义提示词模板");
      return;
    }

    await saveCustomAiPromptTemplates([], "已清空自定义提示词模板");
  }

  function restoreAiPromptDefault() {
    const defaultPrompt = aiAssistantDraft.id
      ? defaultAiPromptByAssistantId[aiAssistantDraft.id] ?? ""
      : "";
    applyAiPromptDraftWithUndo(defaultPrompt, defaultPrompt ? "提示词已恢复默认" : "提示词已清空");
  }

  function applyAiAssistantIconPreset(preset: AiAssistantIconPreset) {
    const previousIcon = aiAssistantDraft.icon;
    const nextIcon = preset.id;
    const assistantId = aiAssistantDraft.id ?? null;
    setAiAssistantDraft((current) => ({ ...current, icon: nextIcon }));
    if (previousIcon === nextIcon) {
      setActionMessage(`助手图标已填入：${assistantIconLabel(nextIcon, displayLanguage)}`);
      return;
    }

    setActionMessageWithActions(
      `助手图标已填入：${assistantIconLabel(nextIcon, displayLanguage)}`,
      [
        {
          id: "restoreAiAssistantIconDraft",
          label: "撤销",
          assistantId,
          icon: previousIcon,
          expectedIcon: nextIcon,
        },
      ],
    );
  }

  function resetAiAssistantDraft(message = "已放弃助手编辑") {
    const savedAssistant = aiAssistantDraft.id
      ? aiAssistants.find((assistant) => assistant.id === aiAssistantDraft.id)
      : selectedAiAssistantId
        ? aiAssistants.find((assistant) => assistant.id === selectedAiAssistantId)
        : null;

    if (savedAssistant) {
      setAiAssistantDraft(assistantToDraft(savedAssistant));
      setSelectedAiAssistantId(savedAssistant.id);
    } else {
      setAiAssistantDraft({
        name: "",
        icon: "ai",
        description: "",
        modelProfileId: "",
        systemPrompt: "",
        enabled: true,
        sortOrder: aiAssistants.length,
      });
    }

    setActionMessage(message);
  }

  function cancelAiPromptDraft() {
    resetAiAssistantDraft();
  }

  function handleAiAssistantFieldKeyDown(
    event: ReactKeyboardEvent<HTMLInputElement>,
  ) {
    if (event.nativeEvent.isComposing) {
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      void saveAiAssistant();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      resetAiAssistantDraft();
    }
  }

  function handleAiPromptKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void saveAiAssistant();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      cancelAiPromptDraft();
    }
  }

  function setAiAssistantOrderSavedNotice(
    successMessage: string,
    previousRows: AiAssistant[],
    nextRows: AiAssistant[],
    undo = true,
  ) {
    createOrderSavedNotice(
      {
        successMessage,
        previousItems: previousRows,
        nextItems: nextRows,
        getId: (assistant) => assistant.id,
        undoActionId: "restoreAiAssistantOrder",
        undo,
      },
      { setActionMessage, setActionMessageWithActions },
    );
  }

  async function saveAiAssistantOrder(
    nextRows: AiAssistant[],
    successMessage = "助手顺序已保存",
    options: UndoOptions = {},
  ) {
    const previousRows = aiAssistantSettingsRows;
    const changedRows = nextRows.filter((row) => {
      const currentRow = previousRows.find((item) => item.id === row.id);
      return !currentRow || currentRow.sortOrder !== row.sortOrder;
    });
    if (changedRows.length === 0) {
      setAiAssistantOrderSavedNotice(
        successMessage,
        previousRows,
        nextRows,
        options.undo !== false,
      );
      clearError();
      return;
    }

    await invokeWithError("AI", "助手排序保存失败", async () => {
      const updatedRows: AiAssistant[] = [];
      for (const row of changedRows) {
        updatedRows.push(
          await invoke<AiAssistant>("save_ai_assistant", {
            input: assistantToDraft(row),
          }),
        );
      }
      setAiAssistants((current) => mergeAiAssistants(current, updatedRows));
      setAiAssistantDraft((current) => {
        const updated = current.id
          ? updatedRows.find((assistant) => assistant.id === current.id)
          : null;
        return updated ? { ...current, sortOrder: updated.sortOrder } : current;
      });
      setAiAssistantOrderSavedNotice(
        successMessage,
        previousRows,
        nextRows,
        options.undo !== false,
      );
      clearError();
    });
  }

  async function deleteAiAssistant(id: string) {
    if (!window.confirm("删除这个助手？")) {
      return;
    }
    await invokeWithError("AI", "助手删除失败", async () => {
      await invoke("delete_ai_assistant", { id });
      await loadAiData(null);
      setActionMessage("助手已删除");
      clearError();
    });
  }

  return {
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
  };
}
