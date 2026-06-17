import { useEffect } from "react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { listen } from "@tauri-apps/api/event";
import type {
  AiChatDeltaEvent,
  AiChatDoneEvent,
  AiChatErrorEvent,
  AiMessage,
  AiSettingsTab,
  ErrorScope,
  EverythingStatus,
  ResultContextSession,
  SearchIconsUpdatedEvent,
  SearchProgressEvent,
  SearchResult,
  SettingsSection,
  ViewMode,
} from "../types";
import { cacheResultIcons } from "../utils/iconUtils";
import { mergeIconUpdates } from "../utils/resultMergeUtils";

type OpenSettingsPanelOptions = {
  syncWindow?: boolean;
  aiTab?: AiSettingsTab;
};

type UseAppEventListenersOptions = {
  contextSession: ResultContextSession | null;
  query: string;
  showSettings: boolean;
  viewMode: ViewMode;
  resultIconPathsRef: RefObject<Map<string, string>>;
  setViewMode: Dispatch<SetStateAction<ViewMode>>;
  setShowSettings: Dispatch<SetStateAction<boolean>>;
  setContextSession: Dispatch<SetStateAction<ResultContextSession | null>>;
  setLauncherOpenRevision: Dispatch<SetStateAction<number>>;
  setSelectedIndex: Dispatch<SetStateAction<number>>;
  setAiMessages: Dispatch<SetStateAction<AiMessage[]>>;
  setActiveAiRequestId: Dispatch<SetStateAction<string | null>>;
  setEverythingStatus: Dispatch<SetStateAction<EverythingStatus | null>>;
  setIsSearching: Dispatch<SetStateAction<boolean>>;
  setResults: Dispatch<SetStateAction<SearchResult[]>>;
  setResultsRevision: Dispatch<SetStateAction<number>>;
  loadAiData: () => Promise<void>;
  focusSearchInput: () => void;
  openSettingsPanel: (section: SettingsSection, options?: OpenSettingsPanelOptions) => void;
  openSearchPanel: () => void;
  hideLauncherWindow: () => void;
  isLatestSearchRequest: (requestId: number) => boolean;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setActionMessage: (message: string) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useAppEventListeners({
  contextSession,
  query,
  showSettings,
  viewMode,
  resultIconPathsRef,
  setViewMode,
  setShowSettings,
  setContextSession,
  setLauncherOpenRevision,
  setSelectedIndex,
  setAiMessages,
  setActiveAiRequestId,
  setEverythingStatus,
  setIsSearching,
  setResults,
  setResultsRevision,
  loadAiData,
  focusSearchInput,
  openSettingsPanel,
  openSearchPanel,
  hideLauncherWindow,
  isLatestSearchRequest,
  setSearchResults,
  setActionMessage,
  showError,
  clearError,
}: UseAppEventListenersOptions) {
  useEffect(() => {
    let unlisten: (() => void) | null = null;

    listen("launcher-opened", () => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setViewMode("launcher");
      setShowSettings(false);
      setContextSession(null);
      setLauncherOpenRevision((current) => current + 1);
      focusSearchInput();
    }).then((handler) => {
      unlisten = handler;
    });

    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | null = null;

    listen("ai-opened", () => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setViewMode("ai");
      setShowSettings(false);
      loadAiData().catch((error) => {
        showError("AI", "AI 数据读取失败", error);
      });
    }).then((handler) => {
      unlisten = handler;
    });

    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    const unlisteners: Array<() => void> = [];

    listen<AiChatDeltaEvent>("ai-chat-delta", (event) => {
      const payload = event.payload;
      setAiMessages((current) =>
        current.map((message) =>
          message.id === payload.messageId
            ? { ...message, content: `${message.content}${payload.delta}`, status: "streaming" }
            : message,
        ),
      );
    }).then((handler) => unlisteners.push(handler));

    listen<AiChatDoneEvent>("ai-chat-done", (event) => {
      const payload = event.payload;
      setActiveAiRequestId((current) => (current === payload.requestId ? null : current));
      setAiMessages((current) =>
        current.map((message) =>
          message.id === payload.messageId
            ? { ...message, content: payload.content, status: "complete", error: null }
            : message,
        ),
      );
      setActionMessage("AI 回复完成");
    }).then((handler) => unlisteners.push(handler));

    listen<AiChatErrorEvent>("ai-chat-error", (event) => {
      const payload = event.payload;
      setActiveAiRequestId((current) => (current === payload.requestId ? null : current));
      setAiMessages((current) =>
        current.map((message) =>
          message.id === payload.messageId
            ? { ...message, status: "error", error: payload.error }
            : message,
        ),
      );
      showError("AI", "AI 回复失败", payload.error);
    }).then((handler) => unlisteners.push(handler));

    listen<AiChatErrorEvent>("ai-chat-cancelled", (event) => {
      const payload = event.payload;
      setActiveAiRequestId((current) => (current === payload.requestId ? null : current));
      setAiMessages((current) =>
        current.map((message) =>
          message.id === payload.messageId
            ? { ...message, status: "error", error: "AI 请求已取消" }
            : message,
        ),
      );
      setActionMessage("AI 回复已取消");
    }).then((handler) => unlisteners.push(handler));

    return () => {
      unlisteners.forEach((unlisten) => unlisten());
    };
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | null = null;

    listen("tray-open-settings", () => {
      openSettingsPanel("general", { syncWindow: false });
    }).then((handler) => {
      unlisten = handler;
    });

    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    function handleGlobalKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }

      if (contextSession && viewMode === "launcher" && !showSettings) {
        event.preventDefault();
        event.stopPropagation();
        setContextSession(null);
        setSelectedIndex(0);
        setActionMessage("已返回搜索结果");
        focusSearchInput();
        return;
      }

      if (showSettings) {
        event.preventDefault();
        event.stopPropagation();
        openSearchPanel();
        return;
      }

      if (viewMode === "launcher" && query.trim().length === 0) {
        event.preventDefault();
        event.stopPropagation();
        hideLauncherWindow();
      }
    }

    window.addEventListener("keydown", handleGlobalKeyDown, true);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown, true);
  }, [contextSession, query, showSettings, viewMode]);

  useEffect(() => {
    let unlisten: (() => void) | null = null;

    listen<{ section: SettingsSection; aiTab?: AiSettingsTab | null }>(
      "settings-opened",
      (event) => {
        openSettingsPanel(event.payload.section, {
          syncWindow: false,
          aiTab: event.payload.aiTab ?? undefined,
        });
      },
    ).then((handler) => {
      unlisten = handler;
    });

    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | null = null;

    listen<EverythingStatus>("tray-everything-status", (event) => {
      setEverythingStatus(event.payload);
      setActionMessage(event.payload.message);
      clearError();
    }).then((handler) => {
      unlisten = handler;
    });

    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | null = null;

    listen<SearchProgressEvent>("search-progress", (event) => {
      if (!isLatestSearchRequest(event.payload.requestId)) {
        return;
      }

      setSearchResults(event.payload.results);
      setSelectedIndex((current) =>
        Math.min(current, Math.max(event.payload.results.length - 1, 0)),
      );
      setActionMessage(event.payload.results.length > 0 ? "已补充文件结果" : "没有匹配结果");
      setIsSearching(false);
      clearError();
    }).then((handler) => {
      unlisten = handler;
    });

    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | null = null;

    listen<SearchIconsUpdatedEvent>("search-icons-updated", (event) => {
      if (!isLatestSearchRequest(event.payload.requestId)) {
        return;
      }

      setResults((current) => {
        const mergedResults = mergeIconUpdates(current, event.payload.icons);
        cacheResultIcons(mergedResults, resultIconPathsRef.current);
        return mergedResults;
      });
      setResultsRevision((current) => current + 1);
    }).then((handler) => {
      unlisten = handler;
    });

    return () => {
      unlisten?.();
    };
  }, []);
}
