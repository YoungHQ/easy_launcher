import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  normalizeLanguagePreference,
  resolveDisplayLanguage,
} from "../../i18n/language";
import { useDisplayTranslations } from "../../i18n/runtimeTranslations";
import { errorMessage } from "../../utils/errorMessage";
import { TODO_SNOOZE_MINUTES } from "../../constants/todo";
import type { LanguageOption, Todo, TodoReminderPayload } from "../../types";

export function TodoReminderApp() {
  const [reminder, setReminder] = useState<TodoReminderPayload | null>(null);
  const [status, setStatus] = useState("等待提醒");
  const [languageOption, setLanguageOption] = useState<LanguageOption>("system");
  const reminderRef = useRef<TodoReminderPayload | null>(null);
  const displayLanguage = resolveDisplayLanguage(languageOption);
  useDisplayTranslations(displayLanguage);

  useEffect(() => {
    invoke<string | null>("get_setting", {
      key: "ui.language",
    })
      .then((value) => setLanguageOption(normalizeLanguagePreference(value)))
      .catch(() => setLanguageOption("system"));

    invoke<TodoReminderPayload | null>("get_pending_todo_reminder")
      .then((payload) => {
        if (payload) {
          showReminder(payload);
        }
      })
      .catch(() => {
        // Browser preview has no backend reminder state.
      });

    const unlisteners: Array<() => void> = [];
    listen<TodoReminderPayload>("todo-reminder", (event) => {
      showReminder(event.payload);
    }).then((handler) => unlisteners.push(handler));

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        snoozeReminder();
      }
    }
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      unlisteners.forEach((unlisten) => unlisten());
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, []);

  function showReminder(payload: TodoReminderPayload) {
    reminderRef.current = payload;
    setReminder(payload);
    setStatus(payload.overdue ? "已过期" : "到时间了");
  }

  async function completeReminder() {
    const currentReminder = reminderRef.current;
    if (!currentReminder) {
      return;
    }
    reminderRef.current = null;
    setReminder(null);
    setStatus("已完成");
    try {
      await invoke<Todo>("complete_todo", { id: currentReminder.todo.id });
    } catch (error) {
      reminderRef.current = currentReminder;
      setReminder(currentReminder);
      setStatus(errorMessage(error, "完成待办失败"));
    }
  }

  async function snoozeReminder() {
    const currentReminder = reminderRef.current;
    if (!currentReminder) {
      return;
    }
    reminderRef.current = null;
    setReminder(null);
    setStatus(`已稍后 ${TODO_SNOOZE_MINUTES} 分钟`);
    try {
      await invoke<Todo>("snooze_todo", {
        id: currentReminder.todo.id,
        minutes: TODO_SNOOZE_MINUTES,
      });
    } catch (error) {
      reminderRef.current = currentReminder;
      setReminder(currentReminder);
      setStatus(errorMessage(error, "稍后提醒失败"));
    }
  }

  return (
    <main className="reminderShell">
      <section className="reminderPanel" aria-label="待办提醒">
        <header className="reminderHeader">
          <span>
            <strong>待办提醒</strong>
            <small>{status}</small>
          </span>
        </header>
        <p>{reminder ? reminder.todo.text : "暂无待处理提醒"}</p>
        {reminder ? (
          <footer>
            <button type="button" onClick={snoozeReminder}>
              稍后
            </button>
            <button type="button" onClick={completeReminder}>
              完成
            </button>
          </footer>
        ) : null}
      </section>
    </main>
  );
}
