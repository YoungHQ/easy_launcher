import { useEffect, useRef } from "react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  AiSettingsTab,
  ResultContextSession,
  SettingsFocusTarget,
  SettingsQuickTarget,
  SettingsReturnSnapshot,
  SettingsSection,
  SlashBoardScope,
  ViewMode,
} from "../types";

type OpenSettingsPanelOptions = {
  syncWindow?: boolean;
  aiTab?: AiSettingsTab;
  focusId?: SettingsFocusTarget;
  message?: string;
};

type UseSettingsPanelNavigationOptions = {
  launcherRef: RefObject<HTMLElement | null>;
  searchInputRef: RefObject<HTMLInputElement | null>;
  settingsSearchInputRef: RefObject<HTMLInputElement | null>;
  showSettings: boolean;
  viewMode: ViewMode;
  query: string;
  selectedIndex: number;
  contextSession: ResultContextSession | null;
  slashBoardScope: SlashBoardScope;
  setViewMode: Dispatch<SetStateAction<ViewMode>>;
  setShowSettings: Dispatch<SetStateAction<boolean>>;
  setQuery: Dispatch<SetStateAction<string>>;
  setSelectedIndex: Dispatch<SetStateAction<number>>;
  setContextSession: Dispatch<SetStateAction<ResultContextSession | null>>;
  setSlashBoardScope: Dispatch<SetStateAction<SlashBoardScope>>;
  setActiveSettingsSection: Dispatch<SetStateAction<SettingsSection>>;
  setActiveAiSettingsTab: Dispatch<SetStateAction<AiSettingsTab>>;
  setPendingSettingsFocusId: Dispatch<SetStateAction<SettingsFocusTarget | null>>;
  setSettingsSearchQuery: Dispatch<SetStateAction<string>>;
  setActionMessage: (message: string) => void;
  clearError: () => void;
};

export function useSettingsPanelNavigation({
  launcherRef,
  searchInputRef,
  settingsSearchInputRef,
  showSettings,
  viewMode,
  query,
  selectedIndex,
  contextSession,
  slashBoardScope,
  setViewMode,
  setShowSettings,
  setQuery,
  setSelectedIndex,
  setContextSession,
  setSlashBoardScope,
  setActiveSettingsSection,
  setActiveAiSettingsTab,
  setPendingSettingsFocusId,
  setSettingsSearchQuery,
  setActionMessage,
  clearError,
}: UseSettingsPanelNavigationOptions) {
  const searchFocusTimerRef = useRef<number | null>(null);
  const settingsReturnSnapshotRef = useRef<SettingsReturnSnapshot | null>(null);
  const settingsHighlightTimerRef = useRef<number | null>(null);
  const settingsHighlightedElementRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return () => {
      if (searchFocusTimerRef.current !== null) {
        window.clearTimeout(searchFocusTimerRef.current);
      }
      if (settingsHighlightTimerRef.current !== null) {
        window.clearTimeout(settingsHighlightTimerRef.current);
      }
      settingsHighlightedElementRef.current?.classList.remove("settingsFocusHighlight");
    };
  }, []);

  function focusSearchInput(selectAll = true) {
    if (searchFocusTimerRef.current !== null) {
      window.clearTimeout(searchFocusTimerRef.current);
    }
    searchFocusTimerRef.current = window.setTimeout(() => {
      searchFocusTimerRef.current = null;
      const input = searchInputRef.current;
      input?.focus();
      if (selectAll) {
        input?.select();
      } else {
        // 将光标移到末尾
        const length = input?.value.length ?? 0;
        input?.setSelectionRange(length, length);
      }
    }, 0);
  }

  function captureSettingsReturnSnapshot() {
    if (showSettings || viewMode !== "launcher") {
      return;
    }

    settingsReturnSnapshotRef.current = {
      query,
      selectedIndex,
      contextSession,
      slashBoardScope,
    };
  }

  async function restoreSettingsReturnSnapshot(): Promise<boolean> {
    const snapshot = settingsReturnSnapshotRef.current;
    settingsReturnSnapshotRef.current = null;
    if (!snapshot) {
      return false;
    }

    setViewMode("launcher");
    setShowSettings(false);
    setQuery(snapshot.query);
    setSelectedIndex(snapshot.selectedIndex);
    setContextSession(snapshot.contextSession);
    setSlashBoardScope(snapshot.slashBoardScope);
    focusSearchInput();
    try {
      await invoke("show_search_window");
      focusSearchInput();
    } catch {
      // Browser preview has no desktop window to resize.
    }
    return true;
  }

  async function openSettingsPanel(
    section: SettingsSection = "general",
    options: OpenSettingsPanelOptions = {},
  ) {
    captureSettingsReturnSnapshot();
    setViewMode("launcher");
    setShowSettings(true);
    setActiveSettingsSection(section);
    if (options.aiTab) {
      setActiveAiSettingsTab(options.aiTab);
    }
    if (options.focusId) {
      setPendingSettingsFocusId(options.focusId);
    }
    setActionMessage(options.message ?? "已打开设置");
    clearError();
    if (options.syncWindow === false) {
      return;
    }
    try {
      await invoke("show_settings_window");
    } catch {
      // Browser preview has no desktop window to resize.
    }
  }

  async function openSettingsTarget(target: SettingsQuickTarget) {
    setSettingsSearchQuery("");
    await openSettingsPanel(target.section, {
      aiTab: target.aiTab,
      focusId: target.focusId,
      message: `已打开设置：${target.label}`,
    });
  }

  async function openSearchPanel() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setViewMode("launcher");
    setShowSettings(false);
    setContextSession(null);
    focusSearchInput();
    try {
      await invoke("show_search_window");
      focusSearchInput();
    } catch {
      // Browser preview has no desktop window to resize.
    }
  }

  async function closeSettingsPanel() {
    if (await restoreSettingsReturnSnapshot()) {
      return;
    }

    await openSearchPanel();
  }

  function focusSettingsTarget(focusId: SettingsFocusTarget | null) {
    window.setTimeout(() => {
      const root = launcherRef.current;
      const target = focusId
        ? root?.querySelector<HTMLElement>(`[data-settings-focus="${focusId}"]`)
        : settingsSearchInputRef.current;
      const fallback =
        settingsSearchInputRef.current ??
        root?.querySelector<HTMLElement>(
          ".settingsContent input, .settingsContent button, .settingsContent textarea, .settingsContent select",
        );

      const focusTarget = target ?? fallback;
      focusTarget?.focus();
      if (target) {
        target.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
        highlightSettingsTarget(target);
      }
    }, 0);
  }

  function highlightSettingsTarget(target: HTMLElement) {
    if (settingsHighlightTimerRef.current !== null) {
      window.clearTimeout(settingsHighlightTimerRef.current);
      settingsHighlightTimerRef.current = null;
    }
    settingsHighlightedElementRef.current?.classList.remove("settingsFocusHighlight");
    settingsHighlightedElementRef.current = target;
    target.classList.add("settingsFocusHighlight");
    settingsHighlightTimerRef.current = window.setTimeout(() => {
      target.classList.remove("settingsFocusHighlight");
      if (settingsHighlightedElementRef.current === target) {
        settingsHighlightedElementRef.current = null;
      }
      settingsHighlightTimerRef.current = null;
    }, 4000);
  }

  return {
    focusSearchInput,
    openSettingsPanel,
    openSettingsTarget,
    openSearchPanel,
    closeSettingsPanel,
    focusSettingsTarget,
  };
}
