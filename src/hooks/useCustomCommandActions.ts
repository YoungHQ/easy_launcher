import type { Dispatch, KeyboardEvent as ReactKeyboardEvent, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  ActionNoticeAction,
  CustomCommand,
  CustomCommandDraft,
  ErrorScope,
  SearchResult,
} from "../types";
import { customCommandNameConflictSources } from "../utils/conflictUtils";
import { customCommandToDraft } from "../utils/converters";
import { customCommandDraftEqual } from "../utils/equality";

type UseCustomCommandActionsOptions = {
  query: string;
  customCommands: CustomCommand[];
  customCommandDraft: CustomCommandDraft;
  setCustomCommands: Dispatch<SetStateAction<CustomCommand[]>>;
  setCustomCommandDraft: Dispatch<SetStateAction<CustomCommandDraft>>;
  invokeSearchWithRecents: (searchQuery: string) => Promise<SearchResult[] | null>;
  invokeWithError: <T>(
    scope: ErrorScope,
    errorTitle: string,
    fn: () => Promise<T>,
  ) => Promise<T | null>;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setActionMessage: (message: string) => void;
  setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useCustomCommandActions({
  query,
  customCommands,
  customCommandDraft,
  setCustomCommands,
  setCustomCommandDraft,
  invokeSearchWithRecents,
  invokeWithError,
  setSearchResults,
  setActionMessage,
  setActionMessageWithActions,
  showError,
  clearError,
}: UseCustomCommandActionsOptions) {
  const customCommandNameConflicts = customCommandNameConflictSources(
    customCommandDraft,
    customCommands,
  );
  const customCommandNameHasBlockingConflict = customCommandNameConflicts.some(
    (conflict) => conflict.blocking,
  );
  const editingCustomCommand = customCommandDraft.id
    ? customCommands.find((command) => command.id === customCommandDraft.id) ?? null
    : null;
  const customCommandDraftHasContent = Boolean(
    customCommandDraft.name.trim() ||
      customCommandDraft.target.trim() ||
      (customCommandDraft.shell && customCommandDraft.shell !== "cmd") ||
      customCommandDraft.keepWindow === false ||
      (customCommandDraft.executionPolicy && customCommandDraft.executionPolicy !== "remoteSigned"),
  );
  const customCommandDraftChanged = customCommandDraft.id
    ? !editingCustomCommand ||
      !customCommandDraftEqual(customCommandDraft, customCommandToDraft(editingCustomCommand))
    : customCommandDraftHasContent;
  const customCommandDraftStatus = customCommandDraft.id
    ? customCommandDraftChanged
      ? "已修改，Enter 保存，Esc/更多可放弃"
      : "正在编辑，尚未修改"
    : customCommandDraftHasContent
      ? "未保存，Enter 保存，Esc 放弃"
      : "";

  function resetCustomCommandDraft(message?: string) {
    setCustomCommandDraft({
      name: "",
      commandType: "script",
      target: "",
      shell: "cmd",
      keepWindow: true,
      executionPolicy: null,
    });
    if (message) {
      setActionMessage(message);
    }
  }

  function applyCustomCommandDraftWithUndo(
    nextDraft: CustomCommandDraft,
    message: string,
    options: { showUnchangedMessage?: boolean } = {},
  ) {
    const previousDraft = customCommandDraft;
    setCustomCommandDraft(nextDraft);
    if (customCommandDraftEqual(previousDraft, nextDraft)) {
      if (options.showUnchangedMessage !== false) {
        setActionMessage(message);
      }
      clearError();
      return;
    }

    setActionMessageWithActions(message, [
      {
        id: "restoreCustomCommandDraft",
        label: "撤销",
        draft: previousDraft,
        expectedDraft: nextDraft,
      },
    ]);
    clearError();
  }

  async function saveCustomCommand() {
    if (!customCommandDraft.name.trim() || !customCommandDraft.target.trim()) {
      showError(
        "配置",
        customCommandDraft.commandType === "script"
          ? "自定义命令名称和脚本内容不能为空"
          : "自定义命令名称和目标不能为空",
      );
      return;
    }

    const blockingConflict = customCommandNameConflictSources(
      customCommandDraft,
      customCommands,
      { includeEmpty: true },
    ).find((conflict) => conflict.blocking);
    if (blockingConflict) {
      showError("配置", blockingConflict.message);
      return;
    }

    await invokeWithError("配置", "自定义命令保存失败", async () => {
      await invoke<CustomCommand>("save_custom_command", {
        input: {
          ...customCommandDraft,
          commandType: "script",
          shell: customCommandDraft.shell ?? "cmd",
          keepWindow: customCommandDraft.keepWindow ?? true,
          executionPolicy:
            (customCommandDraft.shell ?? "cmd") === "cmd"
              ? null
              : customCommandDraft.executionPolicy ?? "remoteSigned",
        },
      });
      const commands = await invoke<CustomCommand[]>("list_custom_commands");
      const response = await invokeSearchWithRecents(query);
      setCustomCommands(commands);
      if (response !== null) {
        setSearchResults(response);
      }
      resetCustomCommandDraft();
      setActionMessage("自定义命令已保存");
      clearError();
    });
  }

  function handleCustomCommandEditorKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void saveCustomCommand();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      if (customCommandDraft.id || customCommandDraftHasContent) {
        resetCustomCommandDraft(customCommandDraft.id ? "已取消编辑" : "已放弃命令草稿");
      }
    }
  }

  function editCustomCommand(command: CustomCommand) {
    applyCustomCommandDraftWithUndo(
      customCommandToDraft(command),
      `正在编辑：${command.name}`,
    );
  }

  async function deleteCustomCommand(command: CustomCommand) {
    await invokeWithError("配置", `自定义命令删除失败：${command.name}`, async () => {
      await invoke("delete_custom_command", { id: command.id });
      const commands = await invoke<CustomCommand[]>("list_custom_commands");
      const response = await invokeSearchWithRecents(query);
      setCustomCommands(commands);
      if (response !== null) {
        setSearchResults(response);
      }
      if (customCommandDraft.id === command.id) {
        resetCustomCommandDraft();
      }
      setActionMessageWithActions(`已删除：${command.name}`, [
        {
          id: "undoCustomCommandDelete",
          label: "撤销",
          command,
        },
      ]);
      clearError();
    });
  }

  return {
    customCommandNameConflicts,
    customCommandNameHasBlockingConflict,
    customCommandDraftChanged,
    customCommandDraftStatus,
    applyCustomCommandDraftWithUndo,
    resetCustomCommandDraft,
    saveCustomCommand,
    handleCustomCommandEditorKeyDown,
    editCustomCommand,
    deleteCustomCommand,
  };
}
