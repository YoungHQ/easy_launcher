import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { TODO_SNOOZE_MINUTES } from "../constants/todo";
import {
  localDateTimeInputValue,
  parsePromptLocalDateTime,
  formatTodoReminderTime,
} from "../utils/dateTimeUtils";
import {
  parseTodoNewQuery,
  todoReminderDate,
  defaultTodoCustomDate,
} from "../utils/todoUtils";
import type {
  ErrorScope,
  ResultContextSession,
  SearchResult,
  Todo,
  TodoDraft,
  TodoNewDraft,
} from "../types";

type UseTodoActionsOptions = {
  query: string;
  toolMenuAlias: string;
  invokeSearchWithRecents: (searchQuery: string) => Promise<SearchResult[] | null>;
  setQuery: Dispatch<SetStateAction<string>>;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setSelectedIndex: Dispatch<SetStateAction<number>>;
  setContextSession: Dispatch<SetStateAction<ResultContextSession | null>>;
  setActionMessage: (message: string) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
  focusSearchInput: () => void;
};

export function useTodoActions({
  query,
  toolMenuAlias,
  invokeSearchWithRecents,
  setQuery,
  setSearchResults,
  setSelectedIndex,
  setContextSession,
  setActionMessage,
  showError,
  clearError,
  focusSearchInput,
}: UseTodoActionsOptions) {
  const [todoDraft, setTodoDraft] = useState<TodoDraft | null>(null);

  async function refreshTodoSearch(message: string, searchQuery = query) {
    const response = await invokeSearchWithRecents(searchQuery);
    if (response !== null) {
      setSearchResults(response);
      setSelectedIndex(0);
    }
    setActionMessage(message);
    clearError();
  }

  function openTodoDraftFromQuery(currentQuery: string): boolean {
    const parsed = parseTodoNewQuery(currentQuery, toolMenuAlias);
    if (!parsed) {
      return false;
    }
    if (!parsed.text.trim()) {
      showError("待办", "请输入待办内容，例如 /todo new 买牛奶 30m");
      return true;
    }

    if (parsed.hasReminderTime) {
      void saveTodoFromDraft(parsed);
      return true;
    }

    setTodoDraft({
      text: parsed.text,
      preset: parsed.preset,
      customDate: parsed.customDate,
      customTime: parsed.customTime,
      notice: null,
      saving: false,
    });
    setSelectedIndex(0);
    setContextSession(null);
    setActionMessage("选择待办提醒时间");
    clearError();
    return true;
  }

  async function saveTodoFromDraft(draft: TodoNewDraft): Promise<boolean> {
    const text = draft.text.trim();
    const remindAt = todoReminderDate(draft.preset, draft.customDate, draft.customTime);
    if (!text) {
      showError("待办", "待办内容不能为空");
      return false;
    }
    if (!remindAt || remindAt.getTime() <= Date.now() + 60_000) {
      showError("待办", "提醒时间必须晚于当前时间");
      return false;
    }

    setActionMessage("正在加入待办");
    try {
      await invoke<Todo>("save_todo", {
        input: {
          text,
          sourceApp: null,
          remindAt: remindAt.toISOString(),
        },
      });
      setTodoDraft(null);
      const nextQuery = `${toolMenuAlias || "/"}todo`;
      setQuery(nextQuery);
      await refreshTodoSearch(
        `已加入待办，将于 ${formatTodoReminderTime(remindAt)} 提醒：${text}`,
        nextQuery,
      );
      focusSearchInput();
      return true;
    } catch (error) {
      showError("待办", "待办保存失败", error);
      return false;
    }
  }

  function cancelTodoDraft() {
    setTodoDraft(null);
    setActionMessage("已取消新建待办");
    focusSearchInput();
  }

  async function saveTodoDraft() {
    if (!todoDraft || todoDraft.saving) {
      return;
    }
    const text = todoDraft.text.trim();
    if (!text) {
      setTodoDraft({ ...todoDraft, notice: "待办内容不能为空" });
      return;
    }

    const remindAt = todoReminderDate(
      todoDraft.preset,
      todoDraft.customDate,
      todoDraft.customTime,
    );
    if (!remindAt || remindAt.getTime() <= Date.now() + 60_000) {
      setTodoDraft({ ...todoDraft, notice: "请选择晚于当前时间的提醒时间" });
      return;
    }

    setTodoDraft({ ...todoDraft, saving: true, notice: null });
    const saved = await saveTodoFromDraft({ ...todoDraft, text, hasReminderTime: true });
    if (!saved) {
      setTodoDraft({
        ...todoDraft,
        saving: false,
        notice: "待办保存失败",
      });
    }
  }

  async function completeTodoResult(result: SearchResult) {
    try {
      await invoke<Todo>("complete_todo", { id: result.id });
      await refreshTodoSearch(`已完成待办：${result.title}`);
    } catch (error) {
      showError("待办", `完成待办失败：${result.title}`, error);
    }
  }

  async function snoozeTodoResult(result: SearchResult) {
    try {
      await invoke<Todo>("snooze_todo", { id: result.id, minutes: TODO_SNOOZE_MINUTES });
      await refreshTodoSearch(`已稍后 ${TODO_SNOOZE_MINUTES} 分钟：${result.title}`);
    } catch (error) {
      showError("待办", `稍后提醒失败：${result.title}`, error);
    }
  }

  async function editTodoReminderTime(result: SearchResult) {
    const value = window.prompt(
      "输入新的提醒时间，例如 2026-06-09 21:30",
      localDateTimeInputValue(defaultTodoCustomDate()),
    );
    if (!value?.trim()) {
      setActionMessage(`已取消修改提醒时间：${result.title}`);
      return;
    }

    const remindAt = parsePromptLocalDateTime(value);
    if (!remindAt) {
      showError("待办", "提醒时间格式无效");
      return;
    }
    if (remindAt.getTime() <= Date.now() + 60_000) {
      showError("待办", "提醒时间必须晚于当前时间");
      return;
    }

    try {
      await invoke<Todo>("update_todo", {
        input: {
          id: result.id,
          remindAt: remindAt.toISOString(),
        },
      });
      await refreshTodoSearch(`已修改提醒时间：${formatTodoReminderTime(remindAt)}`);
    } catch (error) {
      showError("待办", `修改提醒时间失败：${result.title}`, error);
    }
  }

  async function editTodoText(result: SearchResult) {
    const value = window.prompt("修改待办内容", result.title);
    if (!value?.trim()) {
      setActionMessage(`已取消修改待办：${result.title}`);
      return;
    }

    try {
      await invoke<Todo>("update_todo", {
        input: {
          id: result.id,
          text: value.trim(),
        },
      });
      await refreshTodoSearch(`已修改待办：${value.trim()}`);
    } catch (error) {
      showError("待办", `修改待办失败：${result.title}`, error);
    }
  }

  async function deleteTodoResult(result: SearchResult) {
    if (!window.confirm(`删除此待办？\n\n${result.title}`)) {
      setActionMessage(`已取消删除待办：${result.title}`);
      return;
    }

    try {
      await invoke("delete_todo", { id: result.id });
      await refreshTodoSearch(`已删除待办：${result.title}`);
    } catch (error) {
      showError("待办", `删除待办失败：${result.title}`, error);
    }
  }

  return {
    todoDraft,
    setTodoDraft,
    openTodoDraftFromQuery,
    cancelTodoDraft,
    saveTodoDraft,
    completeTodoResult,
    snoozeTodoResult,
    editTodoReminderTime,
    editTodoText,
    deleteTodoResult,
  };
}
