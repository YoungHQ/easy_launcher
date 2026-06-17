import type { Dispatch, RefObject, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  ActionNoticeAction,
  AiAssistant,
  AiAssistantDraft,
  AiChatStarted,
  AiConversation,
  AiMessage,
  AiModelProfile,
  AiProvider,
  AiProviderModel,
  ErrorScope,
} from "../types";
import { assistantModelSummary } from "../utils/aiUtils";
import { assistantToDraft } from "../utils/converters";

type ModelBinding = {
  providerId: string;
  modelName: string;
};

type UseAiChatActionsOptions = {
  selectedAiAssistant: AiAssistant | undefined;
  selectedAiAssistantId: string | null;
  selectedAiConversation: AiConversation | null;
  selectedChatModelBindingParts: ModelBinding | null;
  aiAssistants: AiAssistant[];
  aiConversations: AiConversation[];
  aiModelProfiles: AiModelProfile[];
  aiProviders: AiProvider[];
  enabledAiProviderModels: AiProviderModel[];
  aiInput: string;
  activeAiRequestId: string | null;
  renamingAiConversationId: string | null;
  renamingAiConversationTitle: string;
  aiInputRef: RefObject<HTMLTextAreaElement | null>;
  setSelectedAiAssistantId: Dispatch<SetStateAction<string | null>>;
  setAiAssistantDraft: Dispatch<SetStateAction<AiAssistantDraft>>;
  setAiAssistants: Dispatch<SetStateAction<AiAssistant[]>>;
  setAiConversations: Dispatch<SetStateAction<AiConversation[]>>;
  setSelectedAiConversationId: Dispatch<SetStateAction<string | null>>;
  setAiMessages: Dispatch<SetStateAction<AiMessage[]>>;
  setRenamingAiConversationId: Dispatch<SetStateAction<string | null>>;
  setRenamingAiConversationTitle: Dispatch<SetStateAction<string>>;
  setAiInput: Dispatch<SetStateAction<string>>;
  setActiveAiRequestId: Dispatch<SetStateAction<string | null>>;
  loadAiConversations: (assistantId: string | null) => Promise<AiConversation[]>;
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

export function useAiChatActions({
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
}: UseAiChatActionsOptions) {
  async function selectAiAssistant(id: string) {
    setSelectedAiAssistantId(id);
    const assistant = aiAssistants.find((item) => item.id === id);
    if (assistant) {
      setAiAssistantDraft(assistantToDraft(assistant));
    }
    await invokeWithError("AI", "会话读取失败", async () => {
      const conversations = await loadAiConversations(id);
      setAiConversations(conversations);
      const conversationId = conversations[0]?.id ?? null;
      setSelectedAiConversationId(conversationId);
      setAiMessages(
        conversationId
          ? await invoke<AiMessage[]>("list_ai_messages", { conversationId })
          : [],
      );
      clearError();
    });
  }

  async function selectAiConversation(id: string) {
    setSelectedAiConversationId(id);
    const conversation = aiConversations.find((item) => item.id === id);
    if (conversation && conversation.assistantId !== selectedAiAssistantId) {
      setSelectedAiAssistantId(conversation.assistantId);
      const assistant = aiAssistants.find((item) => item.id === conversation.assistantId);
      if (assistant) {
        setAiAssistantDraft(assistantToDraft(assistant));
      }
    }
    await invokeWithError("AI", "消息读取失败", async () => {
      setAiMessages(await invoke<AiMessage[]>("list_ai_messages", { conversationId: id }));
      clearError();
    });
  }

  async function updateSelectedAiAssistantProvider(providerId: string) {
    const firstModel = enabledAiProviderModels.find((model) => model.providerId === providerId);
    if (!firstModel) {
      showError("AI", "请选择可用模型");
      return;
    }
    await updateSelectedAiAssistantModel(providerId, firstModel.modelName);
  }

  async function updateSelectedAiAssistantModel(providerId: string, modelName: string) {
    if (!selectedAiAssistant || activeAiRequestId) {
      return;
    }
    if (!providerId || !modelName) {
      showError("AI", "请选择可用模型");
      return;
    }
    const previousBinding = selectedChatModelBindingParts;
    const assistantId = selectedAiAssistant.id;
    const assistantName = selectedAiAssistant.name;
    const previousModelAvailable = previousBinding
      ? enabledAiProviderModels.some(
          (model) =>
            model.providerId === previousBinding.providerId &&
            model.modelName === previousBinding.modelName,
        )
      : false;

    await invokeWithError("AI", "聊天模型切换失败", async () => {
      const assistant = await invoke<AiAssistant>("set_ai_assistant_model", {
        assistantId,
        providerId,
        modelName,
      });
      setAiAssistants((current) =>
        current.map((item) => (item.id === assistant.id ? assistant : item)),
      );
      setAiAssistantDraft((current) =>
        current.id === assistant.id ? assistantToDraft(assistant) : current,
      );
      const message = `聊天模型已切换：${assistantModelSummary(
        assistant,
        aiModelProfiles,
        aiProviders,
        enabledAiProviderModels,
      )}`;
      if (
        previousBinding &&
        previousModelAvailable &&
        (previousBinding.providerId !== providerId || previousBinding.modelName !== modelName)
      ) {
        setActionMessageWithActions(message, [
          {
            id: "restoreAiAssistantModelBinding",
            label: "撤销",
            assistantId,
            assistantName,
            providerId: previousBinding.providerId,
            modelName: previousBinding.modelName,
            expectedProviderId: providerId,
            expectedModelName: modelName,
          },
        ]);
      } else {
        setActionMessage(message);
      }
      clearError();
    });
  }

  function startNewAiConversation() {
    setSelectedAiConversationId(null);
    setAiMessages([]);
    setRenamingAiConversationId(null);
    setActionMessage("已准备新 AI 会话");
    window.setTimeout(() => aiInputRef.current?.focus(), 0);
  }

  async function sendAiMessage() {
    if (!selectedAiAssistant || !aiInput.trim() || activeAiRequestId) {
      return;
    }
    const requestId = `ai-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const message = aiInput.trim();
    const conversationId =
      selectedAiConversation?.assistantId === selectedAiAssistant.id ? selectedAiConversation.id : null;
    const isNewConversation = conversationId === null;
    setAiInput("");
    if (aiInputRef.current) {
      // Collapse the auto-grown composer back to a single row after sending.
      aiInputRef.current.style.height = "auto";
    }
    setActiveAiRequestId(requestId);
    try {
      const started = await invoke<AiChatStarted>("send_ai_chat_message", {
        request: {
          requestId,
          assistantId: selectedAiAssistant.id,
          conversationId,
          message,
        },
      });
      setSelectedAiConversationId(started.conversationId);
      setAiMessages((current) =>
        isNewConversation
          ? [started.userMessage, started.assistantMessage]
          : [...current, started.userMessage, started.assistantMessage],
      );
      const conversations = await loadAiConversations(selectedAiAssistant.id);
      setAiConversations(conversations);
      setSelectedAiConversationId(started.conversationId);
      setActionMessage("AI 正在回复");
      clearError();
    } catch (error) {
      setActiveAiRequestId(null);
      setAiInput(message);
      showError("AI", "发送消息失败", error);
    }
  }

  async function cancelAiMessage() {
    if (!activeAiRequestId) {
      return;
    }
    try {
      await invoke("cancel_ai_chat_message", { requestId: activeAiRequestId });
      setActionMessage("正在取消 AI 回复");
    } catch (error) {
      showError("AI", "取消 AI 回复失败", error);
    }
  }

  async function deleteAiMessage(id: string) {
    await invokeWithError("AI", "消息删除失败", async () => {
      await invoke("delete_ai_message", { id });
      setAiMessages((current) => current.filter((message) => message.id !== id));
      setActionMessage("消息已删除");
      clearError();
    });
  }

  async function deleteAiConversation(id: string) {
    if (!window.confirm("删除这个会话及其消息？")) {
      return;
    }
    await invokeWithError("AI", "会话删除失败", async () => {
      await invoke("delete_ai_conversation", { id });
      await loadAiData(selectedAiAssistantId);
      setActionMessage("会话已删除");
      clearError();
    });
  }

  function startRenameAiConversation(conversation: AiConversation) {
    setRenamingAiConversationId(conversation.id);
    setRenamingAiConversationTitle(conversation.title || "新会话");
  }

  async function saveAiConversationTitle() {
    if (!renamingAiConversationId) {
      return;
    }
    await invokeWithError("AI", "会话重命名失败", async () => {
      await invoke("rename_ai_conversation", {
        id: renamingAiConversationId,
        title: renamingAiConversationTitle,
      });
      setAiConversations((current) =>
        current.map((conversation) =>
          conversation.id === renamingAiConversationId
            ? { ...conversation, title: renamingAiConversationTitle }
            : conversation,
        ),
      );
      setRenamingAiConversationId(null);
      setActionMessage("会话已重命名");
      clearError();
    });
  }

  return {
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
  };
}
