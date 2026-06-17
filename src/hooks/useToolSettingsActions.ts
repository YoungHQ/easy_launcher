import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  ActionNoticeAction,
  ErrorScope,
  ResultAlias,
  SearchResult,
  SlashBoardScope,
  SlashBoardScopeSetting,
  WebSearchTemplate,
} from "../types";
import { toolAliasConflictSources } from "../utils/conflictUtils";
import { slashBoardScopeSettingsEqual } from "../utils/equality";
import { normalizeSlashBoardScopeSettings } from "../utils/slashBoardUtils";

type UseToolSettingsActionsOptions = {
  query: string;
  toolMenuAlias: string;
  savedToolMenuAlias: string;
  resultAliases: ResultAlias[];
  webSearchTemplates: WebSearchTemplate[];
  slashBoardScopeSettings: SlashBoardScopeSetting[];
  defaultSlashBoardScopeSettings: SlashBoardScopeSetting[];
  setToolMenuAlias: Dispatch<SetStateAction<string>>;
  setSavedToolMenuAlias: Dispatch<SetStateAction<string>>;
  setSlashBoardScopeSettings: Dispatch<SetStateAction<SlashBoardScopeSetting[]>>;
  invokeSearchWithRecents: (searchQuery: string) => Promise<SearchResult[] | null>;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setActionMessage: (message: string) => void;
  setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useToolSettingsActions({
  query,
  toolMenuAlias,
  savedToolMenuAlias,
  resultAliases,
  webSearchTemplates,
  slashBoardScopeSettings,
  defaultSlashBoardScopeSettings,
  setToolMenuAlias,
  setSavedToolMenuAlias,
  setSlashBoardScopeSettings,
  invokeSearchWithRecents,
  setSearchResults,
  setActionMessage,
  setActionMessageWithActions,
  showError,
  clearError,
}: UseToolSettingsActionsOptions) {
  const toolAliasConflicts = toolAliasConflictSources(
    toolMenuAlias,
    resultAliases,
    webSearchTemplates,
  );
  const toolAliasHasBlockingConflict = toolAliasConflicts.some((conflict) => conflict.blocking);

  async function saveToolMenuAlias() {
    const previousAlias = savedToolMenuAlias;
    const nextAlias = toolMenuAlias.trim();
    const blockingConflict = toolAliasConflictSources(
      nextAlias,
      resultAliases,
      webSearchTemplates,
    ).find((conflict) => conflict.blocking);
    if (blockingConflict) {
      showError("配置", blockingConflict.message);
      return;
    }
    setToolMenuAlias(nextAlias);

    try {
      await invoke("set_setting", {
        key: "tools.menu.alias",
        value: nextAlias,
      });
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      setSavedToolMenuAlias(nextAlias);
      if (previousAlias === nextAlias) {
        setActionMessage(`快捷入口已保存：${nextAlias}`);
      } else {
        setActionMessageWithActions(`快捷入口已保存：${nextAlias}`, [
          {
            id: "restoreToolMenuAlias",
            label: "撤销",
            alias: previousAlias,
            expectedAlias: nextAlias,
          },
        ]);
      }
      clearError();
    } catch (error) {
      setToolMenuAlias(previousAlias);
      showError("配置", "快捷入口保存失败", error);
    }
  }

  async function saveSlashBoardScopeSettings(
    nextSettings: SlashBoardScopeSetting[],
    successMessage = "Slash Board 菜单已保存",
    options: { undo?: boolean } = {},
  ) {
    const previousSettings = slashBoardScopeSettings;
    const normalizedSettings = normalizeSlashBoardScopeSettings(nextSettings);
    setSlashBoardScopeSettings(normalizedSettings);

    try {
      await invoke("set_setting", {
        key: "slash.board.scopes",
        value: JSON.stringify(normalizedSettings),
      });
      if (
        options.undo !== false &&
        !slashBoardScopeSettingsEqual(previousSettings, normalizedSettings)
      ) {
        setActionMessageWithActions(successMessage, [
          {
            id: "restoreSlashBoardScopeSettings",
            label: "撤销",
            settings: previousSettings,
            expectedSettings: normalizedSettings,
          },
        ]);
      } else {
        setActionMessage(successMessage);
      }
      clearError();
    } catch (error) {
      setSlashBoardScopeSettings(previousSettings);
      showError("配置", "Slash Board 菜单保存失败", error);
    }
  }

  function resetSlashBoardScopeSettings() {
    void saveSlashBoardScopeSettings(
      defaultSlashBoardScopeSettings,
      "Slash Board 菜单已恢复默认",
    );
  }

  function updateSlashBoardScopeVisibility(scopeId: SlashBoardScope, visible: boolean) {
    const visibleCount = slashBoardScopeSettings.filter((setting) => setting.visible).length;
    if (!visible && visibleCount <= 1) {
      setActionMessage("Slash Board 至少保留一个范围");
      return;
    }

    void saveSlashBoardScopeSettings(
      slashBoardScopeSettings.map((setting) =>
        setting.id === scopeId ? { ...setting, visible } : setting,
      ),
    );
  }

  return {
    toolAliasConflicts,
    toolAliasHasBlockingConflict,
    saveToolMenuAlias,
    saveSlashBoardScopeSettings,
    resetSlashBoardScopeSettings,
    updateSlashBoardScopeVisibility,
  };
}
