import { useEffect, useRef } from "react";
import type { UIEvent as ReactUIEvent } from "react";
import type { AiMessage, ViewMode } from "../types";

export function useAiMessageAutoScroll(
  messages: AiMessage[],
  selectedConversationId: string | null,
  viewMode: ViewMode,
) {
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    stickToBottomRef.current = true;
  }, [selectedConversationId]);

  useEffect(() => {
    if (viewMode !== "ai") {
      return;
    }
    const list = messageListRef.current;
    if (!list || !stickToBottomRef.current) {
      return;
    }
    list.scrollTop = list.scrollHeight;
  }, [messages, viewMode]);

  function handleMessageListScroll(event: ReactUIEvent<HTMLDivElement>) {
    const list = event.currentTarget;
    stickToBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 24;
  }

  return {
    messageListRef,
    handleMessageListScroll,
  };
}
