import { useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { cleanedSelectionText } from "../../../utils/aiUtils";
import { errorMessage } from "../../../utils/errorMessage";
import { phraseInputFromText } from "../../../utils/phraseUtils";
import { mergeAiMessages } from "../../../utils/resultMergeUtils";
import type {
  AiChatStarted,
  AiSelectionAction,
  Phrase,
  SelectionActionSession,
} from "../../../types";

type ActiveSelectionRequest = { requestId: string; assistantId: string };

type UseSelectionAssistantChatOptions = {
  currentAction: AiSelectionAction | null;
  sourceText: string;
  selectedProviderId: string;
  selectedModelName: string;
  setStatus: Dispatch<SetStateAction<string>>;
};

export function useSelectionAssistantChat({
  currentAction,
  sourceText,
  selectedProviderId,
  selectedModelName,
  setStatus,
}: UseSelectionAssistantChatOptions) {
  const [sessions, setSessions] = useState<Record<string, SelectionActionSession>>({});
  const [activeRequest, setActiveRequest] = useState<ActiveSelectionRequest | null>(null);
  const activeRequestRef = useRef<ActiveSelectionRequest | null>(null);
  const pendingSelectionRequestKeys = useRef<Set<string>>(new Set());
  const startedInitialSelectionKeys = useRef<Set<string>>(new Set());
  const currentSession = currentAction ? sessions[currentAction.assistantId] : null;

  function clearSessions() {
    setSessions({});
  }

  function resetInitialRequestKeys() {
    startedInitialSelectionKeys.current.clear();
  }

  function updateSelectionMessage(
    messageId: string,
    updater: (message: SelectionActionSession["messages"][number]) => SelectionActionSession["messages"][number],
  ) {
    setSessions((current) => {
      const next: Record<string, SelectionActionSession> = {};
      for (const [assistantId, session] of Object.entries(current)) {
        next[assistantId] = {
          ...session,
          messages: session.messages.map((message) =>
            message.id === messageId ? updater(message) : message,
          ),
        };
      }
      return next;
    });
  }

  async function startSelectionRequest(
    action = currentAction,
    followup?: string,
    providerOverride?: string,
    modelOverride?: string,
    ignoreActiveRequest = false,
  ) {
    if (!action || !sourceText.trim() || (activeRequest && !ignoreActiveRequest)) {
      return;
    }
    const session = sessions[action.assistantId] ?? {
      conversationId: null,
      messages: [],
      input: "",
      error: null,
    };
    const providerId = providerOverride ?? selectedProviderId;
    const modelName = modelOverride ?? selectedModelName;
    if (!providerId || !modelName) {
      setStatus("请先在 AI / 供应商模型 中启用至少一个模型");
      return;
    }
    const requestKey = [
      action.assistantId,
      session.conversationId ?? "new",
      followup?.trim() || "initial",
      cleanedSelectionText(sourceText),
    ].join(":");
    const isInitialRequest = !followup?.trim() && !session.conversationId;
    if (isInitialRequest && startedInitialSelectionKeys.current.has(requestKey)) {
      return;
    }
    if (pendingSelectionRequestKeys.current.has(requestKey)) {
      return;
    }
    pendingSelectionRequestKeys.current.add(requestKey);
    if (isInitialRequest) {
      startedInitialSelectionKeys.current.add(requestKey);
    }
    const requestId = `selection-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const request = { requestId, assistantId: action.assistantId };
    activeRequestRef.current = request;
    setActiveRequest(request);
    setStatus(`${action.selectionLabel} 正在生成`);
    try {
      const started = await invoke<AiChatStarted>("send_ai_selection_message", {
        request: {
          requestId,
          assistantId: action.assistantId,
          providerId,
          modelName,
          selectionText: sourceText,
          conversationId: session.conversationId,
          message: followup ?? null,
        },
      });
      setSessions((current) => ({
        ...current,
        [action.assistantId]: {
          conversationId: started.conversationId,
          messages: mergeAiMessages([
            ...(current[action.assistantId]?.messages ?? []).filter(
              (message) =>
                message.id !== started.userMessage.id &&
                message.id !== started.assistantMessage.id,
            ),
            started.userMessage,
            started.assistantMessage,
          ]),
          input: "",
          error: null,
        },
      }));
    } catch (error) {
      if (isInitialRequest) {
        startedInitialSelectionKeys.current.delete(requestKey);
      }
      setActiveRequest(null);
      setSessions((current) => ({
        ...current,
        [action.assistantId]: {
          ...session,
          error: errorMessage(error, "划词 AI 请求失败"),
        },
      }));
      setStatus(errorMessage(error, "划词 AI 请求失败"));
    } finally {
      pendingSelectionRequestKeys.current.delete(requestKey);
    }
  }

  async function sendFollowup() {
    if (!currentAction || !currentSession?.input.trim()) {
      return;
    }
    const message = currentSession.input.trim();
    setSessions((current) => ({
      ...current,
      [currentAction.assistantId]: {
        ...(current[currentAction.assistantId] ?? {
          conversationId: null,
          messages: [],
          error: null,
        }),
        input: "",
      },
    }));
    await startSelectionRequest(currentAction, message);
  }

  async function cancelSelectionRequest() {
    const request = activeRequestRef.current;
    if (!request) {
      return;
    }
    try {
      await invoke("cancel_ai_chat_message", { requestId: request.requestId });
      setActiveRequest((current) => (current?.requestId === request.requestId ? null : current));
      setStatus("正在取消 AI 回复");
    } catch (error) {
      setStatus(errorMessage(error, "取消失败"));
      activeRequestRef.current = null;
      setActiveRequest((current) => (current?.requestId === request.requestId ? null : current));
    }
  }

  function cancelActiveSelectionRequestSilently() {
    const request = activeRequestRef.current;
    if (!request) {
      return;
    }
    activeRequestRef.current = null;
    setActiveRequest((current) => (current?.requestId === request.requestId ? null : current));
    invoke("cancel_ai_chat_message", { requestId: request.requestId }).catch(() => {
      // The request may have finished between capture and cancellation.
    });
  }

  async function copyAiReply(content: string) {
    try {
      await invoke("copy_path", { path: content });
      setStatus("AI 回复已复制");
    } catch (error) {
      setStatus(errorMessage(error, "复制失败"));
    }
  }

  async function saveSelectionAiReplyAsPhrase(content: string) {
    if (!content.trim()) {
      setStatus("没有可保存的短语内容");
      return;
    }

    try {
      const existingPhrases = await invoke<Phrase[]>("list_phrases");
      const input = phraseInputFromText(content, existingPhrases);
      const savedPhrase = await invoke<Phrase>("save_phrase", { input });
      setStatus(`已保存为短语：${savedPhrase.title}`);
    } catch (error) {
      setStatus(errorMessage(error, "短语保存失败"));
    }
  }

  function setCurrentSessionInput(value: string) {
    if (!currentAction) {
      return;
    }
    setSessions((current) => ({
      ...current,
      [currentAction.assistantId]: {
        ...(current[currentAction.assistantId] ?? {
          conversationId: null,
          messages: [],
          error: null,
        }),
        input: value,
      },
    }));
  }

  return {
    sessions,
    currentSession,
    activeRequest,
    activeRequestRef,
    setActiveRequest,
    clearSessions,
    resetInitialRequestKeys,
    updateSelectionMessage,
    startSelectionRequest,
    sendFollowup,
    cancelSelectionRequest,
    cancelActiveSelectionRequestSilently,
    copyAiReply,
    saveSelectionAiReplyAsPhrase,
    setCurrentSessionInput,
  };
}
