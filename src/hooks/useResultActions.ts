import type {
  Dispatch,
  DragEvent as ReactDragEvent,
  SetStateAction,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  ActionKind,
  ActionNoticeAction,
  CustomCommand,
  CustomCommandDraft,
  ErrorScope,
  ExclusionRule,
  PinnedResult,
  ResultAlias,
  ResultContextAction,
  ResultContextSession,
  SearchResult,
  SettingsQuickTarget,
} from "../types";
import { contextActionsForResult } from "../utils/contextActionUtils";
import { dispatchResultContextAction } from "../utils/resultContextDispatcher";
import {
  exclusionPrefixForResult,
} from "../utils/pathUtils";
import {
  customCommandTypeFromResult,
  isCarryInCandidate,
  matchesCustomCommandSavableResult,
  matchesExcludableResult,
  matchesPathBackedResult,
  resultName,
  resultRankingInput,
} from "../utils/resultUtils";
import {
  isQuickEntryCategoryResult,
  isQuickEntryToolResult,
  isQuickEntryWebTemplateResult,
  quickEntryCategoryQuery,
  quickEntryToolQueryFromResult,
  webTemplateQueryFromResult,
} from "../utils/quickEntryUtils";
import { settingsTargetFromResult } from "../utils/settingsUtils";

type UseResultActionsOptions = {
  query: string;
  toolMenuAlias: string;
  fileEditorPath: string;
  folderEditorPath: string;
  pinnedResults: PinnedResult[];
  resultAliases: ResultAlias[];
  actionLabels: Record<ActionKind, string>;
  settingsQuickTargets: SettingsQuickTarget[];
  contextSession: ResultContextSession | null;
  setQuery: Dispatch<SetStateAction<string>>;
  setSelectedIndex: Dispatch<SetStateAction<number>>;
  setContextSession: Dispatch<SetStateAction<ResultContextSession | null>>;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setExclusionRules: Dispatch<SetStateAction<ExclusionRule[]>>;
  setCustomCommands: Dispatch<SetStateAction<CustomCommand[]>>;
  setPinnedResults: Dispatch<SetStateAction<PinnedResult[]>>;
  setResultAliases: Dispatch<SetStateAction<ResultAlias[]>>;
  invokeSearchWithRecents: (searchQuery: string) => Promise<SearchResult[] | null>;
  invokeWithError: <T>(
    scope: ErrorScope,
    title: string,
    operation: () => Promise<T>,
  ) => Promise<T | null>;
  openSettingsPanel: () => Promise<void>;
  openSettingsTarget: (target: SettingsQuickTarget) => Promise<void>;
  saveEverythingExePath: (nextPath: string) => Promise<void>;
  saveEditorPaths: (nextFileEditorPath?: string, nextFolderEditorPath?: string) => Promise<void>;
  saveTextAsPhrase: (text: string, titleSeed?: string) => void | Promise<void>;
  completeTodoResult: (result: SearchResult) => void | Promise<void>;
  snoozeTodoResult: (result: SearchResult) => void | Promise<void>;
  editTodoReminderTime: (result: SearchResult) => void | Promise<void>;
  editTodoText: (result: SearchResult) => void | Promise<void>;
  deleteTodoResult: (result: SearchResult) => void | Promise<void>;
  editMarkResult: (result: SearchResult) => void | Promise<void>;
  deleteMarkResult: (result: SearchResult) => void | Promise<void>;
  focusSearchInput: (selectAll?: boolean) => void;
  setActionMessage: (message: string) => void;
  setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useResultActions({
  query,
  toolMenuAlias,
  fileEditorPath,
  folderEditorPath,
  pinnedResults,
  resultAliases,
  actionLabels,
  settingsQuickTargets,
  contextSession,
  setQuery,
  setSelectedIndex,
  setContextSession,
  setSearchResults,
  setExclusionRules,
  setCustomCommands,
  setPinnedResults,
  setResultAliases,
  invokeSearchWithRecents,
  invokeWithError,
  openSettingsPanel,
  openSettingsTarget,
  saveEverythingExePath,
  saveEditorPaths,
  saveTextAsPhrase,
  completeTodoResult,
  snoozeTodoResult,
  editTodoReminderTime,
  editTodoText,
  deleteTodoResult,
  editMarkResult,
  deleteMarkResult,
  focusSearchInput,
  setActionMessage,
  setActionMessageWithActions,
  showError,
  clearError,
}: UseResultActionsOptions) {
  async function executeSelectedResult(result: SearchResult) {
    const settingsTarget = settingsTargetFromResult(result, settingsQuickTargets);
    if (settingsTarget) {
      await openSettingsTarget(settingsTarget);
      return;
    }

    if (result.id === "internal:settings") {
      await openSettingsPanel();
      return;
    }

    if (isQuickEntryCategoryResult(result)) {
      const nextQuery = quickEntryCategoryQuery(result, toolMenuAlias);
      if (!nextQuery) {
        showError("系统", `无法进入入口：${result.title}`);
        return;
      }
      await enterSearchQuery(nextQuery, `已进入：${result.title}`);
      return;
    }

    if (isQuickEntryWebTemplateResult(result)) {
      const nextQuery = webTemplateQueryFromResult(result, toolMenuAlias);
      if (!nextQuery) {
        showError("系统", `无法进入网页搜索模板：${result.title}`);
        return;
      }
      await enterSearchQuery(nextQuery, `已选择网页搜索模板：${result.title}`);
      return;
    }

    if (isQuickEntryToolResult(result)) {
      const nextQuery = quickEntryToolQueryFromResult(result, toolMenuAlias);
      if (!nextQuery) {
        showError("系统", `无法进入工具：${result.title}`);
        return;
      }
      await enterSearchQuery(nextQuery, `已进入：${result.title}`);
      return;
    }

    if (result.id.startsWith("todo:")) {
      openResultContextMenu(result);
      return;
    }

    if (
      result.action === "runCommand" &&
      (result.subtitle === "shutdown" || result.subtitle === "restart") &&
      !window.confirm(`确认执行${result.title}？`)
    ) {
      setActionMessage(`已取消：${result.title}`);
      return;
    }

    await invokeWithError("系统", `执行失败：${result.title}`, async () => {
      await invoke("execute_result", { result, query });
      setActionMessage(`${actionLabels[result.action]}：${result.title}`);
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      clearError();
    });
  }

  async function enterSearchQuery(nextQuery: string, message: string) {
    setQuery(nextQuery);
    setSelectedIndex(0);
    setContextSession(null);
    focusSearchInput(false); // 不全选，光标放在末尾
    setActionMessage(message);
    const response = await invokeSearchWithRecents(nextQuery);
    if (response !== null) {
      setSearchResults(response);
    }
    clearError();
  }

  function startResultDrag(event: ReactDragEvent<HTMLDivElement>, result: SearchResult) {
    if (!isCarryInCandidate(result)) {
      event.preventDefault();
      return;
    }

    const payload = JSON.stringify({
      value: result.subtitle,
      title: result.title,
      kind: result.kind,
    });
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-easy-launcher-result", payload);
    event.dataTransfer.setData("text/plain", result.subtitle);
  }

  async function openResultParent(result: SearchResult) {
    await invokeWithError("系统", `打开目录失败：${result.title}`, async () => {
      await invoke("open_parent_dir", { path: result.subtitle });
      setActionMessage(`打开目录：${result.title}`);
      clearError();
    });
  }

  async function hideResultFromSearch(result: SearchResult) {
    if (!matchesExcludableResult(result)) {
      showError("配置", `无法隐藏此类结果：${result.title}`);
      return;
    }

    if (!window.confirm(`隐藏此结果？\n\n${result.title}\n${result.subtitle}\n\n可在设置的“隐藏”分组恢复。`)) {
      setActionMessage(`已取消隐藏：${result.title}`);
      return;
    }

    await invokeWithError("配置", `隐藏失败：${result.title}`, async () => {
      const savedRule = await invoke<ExclusionRule>("save_exclusion_rule", {
        input: {
          matchType: "id",
          pattern: result.id,
        },
      });
      const loadedExclusionRules = await invoke<ExclusionRule[]>("list_exclusion_rules");
      setExclusionRules(loadedExclusionRules);
      setContextSession(null);
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
        setSelectedIndex(0);
      }
      setActionMessageWithActions(`已隐藏：${result.title}`, [
        {
          id: "openSettings",
          label: "查看设置",
          section: "exclusions",
          focusId: "exclusionPattern",
        },
        {
          id: "undoExclusion",
          label: "撤销",
          ruleId: savedRule.id,
          resultTitle: result.title,
          expectedMatchType: savedRule.matchType,
          expectedPattern: savedRule.pattern,
        },
      ]);
      clearError();
    });
  }

  async function hidePathPrefixFromSearch(result: SearchResult) {
    if (!matchesPathBackedResult(result)) {
      showError("配置", `无法隐藏此类路径：${result.title}`);
      return;
    }

    const prefix = exclusionPrefixForResult(result);
    if (!prefix) {
      showError("配置", `无法识别路径：${result.title}`);
      return;
    }

    if (
      !window.confirm(
        `隐藏此路径前缀？\n\n${prefix}\n\n匹配该前缀的结果会从搜索中隐藏，可在设置的“隐藏”分组恢复。`,
      )
    ) {
      setActionMessage(`已取消隐藏路径：${result.title}`);
      return;
    }

    await invokeWithError("配置", `隐藏路径失败：${result.title}`, async () => {
      const savedRule = await invoke<ExclusionRule>("save_exclusion_rule", {
        input: {
          matchType: "prefix",
          pattern: prefix,
        },
      });
      const loadedExclusionRules = await invoke<ExclusionRule[]>("list_exclusion_rules");
      setExclusionRules(loadedExclusionRules);
      setContextSession(null);
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
        setSelectedIndex(0);
      }
      setActionMessageWithActions(`已隐藏路径：${prefix}`, [
        {
          id: "openSettings",
          label: "查看设置",
          section: "exclusions",
          focusId: "exclusionPattern",
        },
        {
          id: "undoExclusion",
          label: "撤销",
          ruleId: savedRule.id,
          resultTitle: prefix,
          expectedMatchType: savedRule.matchType,
          expectedPattern: savedRule.pattern,
        },
      ]);
      clearError();
    });
  }

  async function runResultAsAdmin(result: SearchResult) {
    await invokeWithError("系统", `以管理员运行失败：${result.title}`, async () => {
      await invoke("run_app_as_admin", { path: result.subtitle });
      setActionMessage(`以管理员运行：${result.title}`);
      clearError();
    });
  }

  async function runResultAsUser(result: SearchResult) {
    const username = window.prompt("输入要使用的 Windows 用户名，例如 .\\User 或 DOMAIN\\User");
    if (!username?.trim()) {
      setActionMessage("已取消以其他用户运行");
      return;
    }

    await invokeWithError("系统", `以其他用户运行失败：${result.title}`, async () => {
      await invoke("run_app_as_different_user", {
        path: result.subtitle,
        username,
      });
      setActionMessage(`以其他用户运行：${result.title}`);
      clearError();
    });
  }

  async function revealResultPath(result: SearchResult) {
    await invokeWithError("系统", `资源管理器选中失败：${result.title}`, async () => {
      await invoke("reveal_path", { path: result.subtitle });
      setActionMessage(`已在资源管理器中选中：${result.title}`);
      clearError();
    });
  }

  async function openShortcutTargetParent(result: SearchResult) {
    await invokeWithError("系统", `打开快捷方式目标位置失败：${result.title}`, async () => {
      await invoke("open_shortcut_target_parent", { path: result.subtitle });
      setActionMessage(`已打开快捷方式目标位置：${result.title}`);
      clearError();
    });
  }

  async function deleteResultPath(result: SearchResult) {
    if (
      !window.confirm(
        `删除此${result.kind === "file" ? "文件或目录" : "应用路径"}？\n\n${result.title}\n${result.subtitle}\n\n此操作会直接删除磁盘文件。`,
      )
    ) {
      setActionMessage(`已取消删除：${result.title}`);
      return;
    }

    await invokeWithError("系统", `删除失败：${result.title}`, async () => {
      await invoke("delete_path", { path: result.subtitle });
      setContextSession(null);
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
        setSelectedIndex(0);
      }
      setActionMessage(`已删除：${result.title}`);
      clearError();
    });
  }

  async function copyFileResult(result: SearchResult) {
    await invokeWithError("系统", `复制文件本体失败：${result.title}`, async () => {
      await invoke("copy_file_to_clipboard", { path: result.subtitle });
      setActionMessage(`已复制文件本体：${result.title}`);
      clearError();
    });
  }

  async function showResultNativeContextMenu(result: SearchResult) {
    await invokeWithError("系统", `Windows 原生菜单打开失败：${result.title}`, async () => {
      await invoke("show_native_context_menu", { path: result.subtitle });
      setActionMessage(`已打开 Windows 原生菜单：${result.title}`);
      clearError();
    });
  }

  async function openResultWithDialog(result: SearchResult) {
    await invokeWithError("系统", `打开方式失败：${result.title}`, async () => {
      await invoke("open_with_dialog", { path: result.subtitle });
      setActionMessage(`打开方式：${result.title}`);
      clearError();
    });
  }

  async function openTerminalAtResult(result: SearchResult) {
    await invokeWithError("系统", `打开终端失败：${result.title}`, async () => {
      await invoke("open_terminal_at_path", { path: result.subtitle });
      setActionMessage(`已在当前目录打开终端：${result.title}`);
      clearError();
    });
  }

  async function openResultWithConfiguredEditor(result: SearchResult) {
    try {
      await invoke("open_configured_editor", { path: result.subtitle });
      setActionMessage(`已用配置编辑器打开：${result.title}`);
      clearError();
    } catch (error) {
      showError("系统", `配置编辑器打开失败：${result.title}`, error);
    }
  }

  async function setResultAsEverythingPath(result: SearchResult) {
    await saveEverythingExePath(result.subtitle);
  }

  async function setResultAsEditorPath(result: SearchResult, kind: "file" | "folder") {
    if (kind === "file") {
      await saveEditorPaths(result.subtitle, folderEditorPath);
    } else {
      await saveEditorPaths(fileEditorPath, result.subtitle);
    }
  }

  async function saveResultAsCustomCommand(result: SearchResult) {
    if (!matchesCustomCommandSavableResult(result)) {
      showError("配置", `无法保存为自定义命令：${result.title}`);
      return;
    }
    const commandType = customCommandTypeFromResult(result);
    await invokeWithError("配置", `保存为自定义命令失败：${result.title}`, async () => {
      const input: CustomCommandDraft = {
        name: resultName(result),
        commandType,
        target: result.subtitle,
      };
      const previousCommands = await invoke<CustomCommand[]>("list_custom_commands");
      const command = await invoke<CustomCommand>("save_custom_command", {
        input,
      });
      const previousCommand = previousCommands.find((item) => item.id === command.id) ?? null;
      const commands = await invoke<CustomCommand[]>("list_custom_commands");
      const response = await invokeSearchWithRecents(query);
      setCustomCommands(commands);
      if (response !== null) {
        setSearchResults(response);
      }
      setActionMessageWithActions(`自定义命令已保存：${command.name}`, [
        {
          id: "openSettings",
          label: "查看设置",
          section: "commands",
          focusId: "commandName",
        },
        {
          id: "undoCustomCommand",
          label: "撤销",
          commandId: command.id,
          commandName: command.name,
          previousCommand,
          expectedCommand: command,
        },
      ]);
      clearError();
    });
  }

  async function setResultQuickAccess(result: SearchResult, pinned: boolean) {
    try {
      await invoke("set_quick_access", { path: result.subtitle, pinned });
      setActionMessage(`${pinned ? "已添加到" : "已从"}快速访问${pinned ? "" : "移除"}：${result.title}`);
      clearError();
    } catch (error) {
      showError("系统", `${pinned ? "添加到" : "移除出"}快速访问失败：${result.title}`, error);
    }
  }

  async function setResultPinned(result: SearchResult, pinned: boolean) {
    const isMarkResult = result.id.startsWith("mark:");
    const actionLabel = isMarkResult ? (pinned ? "置顶" : "取消置顶") : pinned ? "固定" : "取消固定";
    try {
      await invoke<PinnedResult | null>("set_result_pinned", {
        input: resultRankingInput(result),
        pinned,
      });
      const loadedPinnedResults = await invoke<PinnedResult[]>("list_pinned_results");
      setPinnedResults(loadedPinnedResults);
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
        setSelectedIndex(0);
      }
      setActionMessage(`${isMarkResult ? (pinned ? "已置顶" : "已取消置顶") : pinned ? "已固定" : "已取消固定"}：${result.title}`);
      clearError();
    } catch (error) {
      showError("配置", `${actionLabel}失败：${result.title}`, error);
    }
  }

  async function addResultAlias(result: SearchResult) {
    const alias = window.prompt(`为此结果添加 alias：\n\n${result.title}`);
    if (!alias?.trim()) {
      setActionMessage(`已取消添加 alias：${result.title}`);
      return;
    }

    try {
      await invoke<ResultAlias>("save_result_alias", {
        input: {
          ...resultRankingInput(result),
          alias: alias.trim(),
        },
      });
      const loadedResultAliases = await invoke<ResultAlias[]>("list_result_aliases");
      setResultAliases(loadedResultAliases);
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
        setSelectedIndex(0);
      }
      setActionMessage(`Alias 已保存：${alias.trim()} -> ${result.title}`);
      clearError();
    } catch (error) {
      showError("配置", `Alias 保存失败：${result.title}`, error);
    }
  }

  async function deleteResultAliases(result: SearchResult) {
    const aliases = resultAliases.filter((alias) => alias.resultId === result.id);
    if (aliases.length === 0) {
      setActionMessage(`没有可删除的 alias：${result.title}`);
      return;
    }

    if (
      !window.confirm(
        `删除此结果的 alias？\n\n${aliases.map((alias) => alias.alias).join(", ")}\n\n${result.title}`,
      )
    ) {
      return;
    }

    try {
      for (const alias of aliases) {
        await invoke("delete_result_alias", { normalizedAlias: alias.normalizedAlias });
      }
      const loadedResultAliases = await invoke<ResultAlias[]>("list_result_aliases");
      setResultAliases(loadedResultAliases);
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
        setSelectedIndex(0);
      }
      setActionMessage(`已删除 alias：${result.title}`);
      clearError();
    } catch (error) {
      showError("配置", `Alias 删除失败：${result.title}`, error);
    }
  }

  async function copyResultValue(result: SearchResult, value: string, label: string) {
    try {
      await invoke("copy_path", { path: value });
      setActionMessage(`已复制${label}：${result.title}`);
      clearError();
    } catch (error) {
      showError("系统", `复制${label}失败：${result.title}`, error);
    }
  }

  function openResultContextMenu(result: SearchResult) {
    const actions = contextActionsForResult(
      result,
      fileEditorPath,
      folderEditorPath,
      pinnedResults,
      resultAliases,
      actionLabels,
    );
    if (actions.length === 0) {
      setActionMessage(`没有可用操作：${result.title}`);
      return;
    }

    setContextSession({ result, actions, filter: "" });
    setSelectedIndex(0);
    setActionMessage(`上下文菜单：${result.title}`);
    focusSearchInput();
    clearError();
  }

  async function executeContextAction(action: ResultContextAction) {
    if (!contextSession) {
      return;
    }

    const result = contextSession.result;
    setContextSession(null);
    await dispatchResultContextAction(action, result, {
      executeSelectedResult,
      setResultPinned,
      addResultAlias,
      deleteResultAliases,
      openResultParent,
      revealResultPath,
      copyResultValue,
      copyFileResult,
      showResultNativeContextMenu,
      openResultWithConfiguredEditor,
      setResultAsEverythingPath,
      setResultAsEditorPath,
      saveResultAsCustomCommand,
      saveTextAsPhrase,
      openResultWithDialog,
      openTerminalAtResult,
      setResultQuickAccess,
      runResultAsAdmin,
      runResultAsUser,
      openShortcutTargetParent,
      deleteResultPath,
      hideResultFromSearch,
      hidePathPrefixFromSearch,
      completeTodoResult,
      snoozeTodoResult,
      editTodoReminderTime,
      editTodoText,
      deleteTodoResult,
      editMarkResult,
      deleteMarkResult,
    });
  }

  return {
    executeSelectedResult,
    enterSearchQuery,
    startResultDrag,
    openResultContextMenu,
    executeContextAction,
    setResultPinned,
  };
}
