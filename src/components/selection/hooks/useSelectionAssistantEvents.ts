import { useEffect } from "react";
import type {
  Dispatch,
  MutableRefObject,
  RefObject,
  SetStateAction,
} from "react";
import { listen } from "@tauri-apps/api/event";
import type {
  AiChatDeltaEvent,
  AiChatDoneEvent,
  AiChatErrorEvent,
  AiMessage,
  SelectionCaptureEvent,
} from "../../../types";

type ActiveSelectionRequest = { requestId: string; assistantId: string };

type UseSelectionAssistantEventsOptions = {
  activeRequestRef: MutableRefObject<ActiveSelectionRequest | null>;
  showMoreActionsRef: MutableRefObject<boolean>;
  moreActionsButtonRef: RefObject<HTMLButtonElement | null>;
  applySelectionCapture: (event: SelectionCaptureEvent) => void;
  updateSelectionMessage: (
    messageId: string,
    updater: (message: AiMessage) => AiMessage,
  ) => void;
  setActiveRequest: Dispatch<SetStateAction<ActiveSelectionRequest | null>>;
  setShowMoreActions: Dispatch<SetStateAction<boolean>>;
  setStatus: Dispatch<SetStateAction<string>>;
  closeSelectionWindow: () => void;
};

export function useSelectionAssistantEvents({
  activeRequestRef,
  showMoreActionsRef,
  moreActionsButtonRef,
  applySelectionCapture,
  updateSelectionMessage,
  setActiveRequest,
  setShowMoreActions,
  setStatus,
  closeSelectionWindow,
}: UseSelectionAssistantEventsOptions) {
  useEffect(() => {
    const unlisteners: Array<() => void> = [];
    listen<SelectionCaptureEvent>("selection-captured", (event) => {
      applySelectionCapture(event.payload);
    }).then((handler) => unlisteners.push(handler));
    listen<AiChatDeltaEvent>("ai-chat-delta", (event) => {
      if (activeRequestRef.current?.requestId !== event.payload.requestId) {
        return;
      }
      updateSelectionMessage(event.payload.messageId, (message) => ({
        ...message,
        content: `${message.content}${event.payload.delta}`,
        status: "streaming",
      }));
    }).then((handler) => unlisteners.push(handler));
    listen<AiChatDoneEvent>("ai-chat-done", (event) => {
      if (activeRequestRef.current?.requestId !== event.payload.requestId) {
        return;
      }
      activeRequestRef.current = null;
      setActiveRequest((current) =>
        current?.requestId === event.payload.requestId ? null : current,
      );
      updateSelectionMessage(event.payload.messageId, (message) => ({
        ...message,
        content: event.payload.content,
        status: "complete",
        error: null,
      }));
      setStatus("AI 回复完成");
    }).then((handler) => unlisteners.push(handler));
    listen<AiChatErrorEvent>("ai-chat-error", (event) => {
      if (activeRequestRef.current?.requestId !== event.payload.requestId) {
        return;
      }
      activeRequestRef.current = null;
      setActiveRequest((current) =>
        current?.requestId === event.payload.requestId ? null : current,
      );
      updateSelectionMessage(event.payload.messageId, (message) => ({
        ...message,
        status: "error",
        error: event.payload.error,
      }));
      setStatus(event.payload.error);
    }).then((handler) => unlisteners.push(handler));
    listen<{ requestId: string; messageId: string }>("ai-chat-cancelled", (event) => {
      if (activeRequestRef.current?.requestId !== event.payload.requestId) {
        return;
      }
      activeRequestRef.current = null;
      setActiveRequest((current) =>
        current?.requestId === event.payload.requestId ? null : current,
      );
      updateSelectionMessage(event.payload.messageId, (message) => ({
        ...message,
        status: "error",
        error: "AI 请求已取消",
      }));
      setStatus("AI 回复已取消");
    }).then((handler) => unlisteners.push(handler));

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (showMoreActionsRef.current) {
          event.preventDefault();
          event.stopPropagation();
          setShowMoreActions(false);
          window.setTimeout(() => moreActionsButtonRef.current?.focus(), 0);
          return;
        }

        event.preventDefault();
        closeSelectionWindow();
      }
    }
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      unlisteners.forEach((unlisten) => unlisten());
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, []);
}
