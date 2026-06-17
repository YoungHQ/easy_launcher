import type { MouseEvent as ReactMouseEvent } from "react";
import type { TodoTimePreset } from "../../types";
import { formatTodoReminderTime } from "../../utils/dateTimeUtils";
import { previewDisplayText } from "../../utils/formatUtils";
import {
  todoReminderDate,
  todoTimePresetOptions,
} from "../../utils/todoUtils";

type SelectionTodoTimeViewProps = {
  sourceText: string;
  todoTimePreset: TodoTimePreset;
  todoCustomDate: string;
  todoCustomTime: string;
  todoNotice: string | null;
  isSavingTodo: boolean;
  onShellMouseDown: (event: ReactMouseEvent<HTMLElement>) => void;
  onPresetChange: (preset: TodoTimePreset) => void;
  onCustomDateChange: (value: string) => void;
  onCustomTimeChange: (value: string) => void;
  onCancel: () => void;
  onSave: () => void | Promise<void>;
};

export function SelectionTodoTimeView({
  sourceText,
  todoTimePreset,
  todoCustomDate,
  todoCustomTime,
  todoNotice,
  isSavingTodo,
  onShellMouseDown,
  onPresetChange,
  onCustomDateChange,
  onCustomTimeChange,
  onCancel,
  onSave,
}: SelectionTodoTimeViewProps) {
  const presetOptions = todoTimePresetOptions();
  const remindAt = todoReminderDate(todoTimePreset, todoCustomDate, todoCustomTime);
  const reminderPreview =
    remindAt && remindAt.getTime() > Date.now() + 60_000
      ? `将于 ${formatTodoReminderTime(remindAt)} 提醒`
      : "提醒时间必须晚于当前时间";
  const todoNoticeIsError = Boolean(todoNotice && !todoNotice.startsWith("已加入待办"));

  return (
    <main className="selectionAssistantShell todoTime" onMouseDown={onShellMouseDown}>
      <section className="selectionTodoPanel" aria-label="划词待办时间选择">
        <header className="selectionTodoHeader">
          <span>
            <strong>加入待办</strong>
            <small>{previewDisplayText(sourceText, 96)}</small>
          </span>
          <button type="button" onClick={onCancel}>
            取消
          </button>
        </header>
        <div className="selectionTodoPresets" role="group" aria-label="提醒时间">
          {presetOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              className={todoTimePreset === option.id ? "active" : ""}
              onClick={() => onPresetChange(option.id)}
            >
              <strong>{option.label}</strong>
              <small>{option.detail}</small>
            </button>
          ))}
        </div>
        {todoTimePreset === "custom" ? (
          <div className="selectionTodoCustom">
            <input
              aria-label="提醒日期"
              type="date"
              value={todoCustomDate}
              onChange={(event) => onCustomDateChange(event.target.value)}
            />
            <input
              aria-label="提醒时间"
              type="time"
              value={todoCustomTime}
              onChange={(event) => onCustomTimeChange(event.target.value)}
            />
          </div>
        ) : null}
        <footer className="selectionTodoFooter">
          <span className={todoNoticeIsError ? "selectionInlineError" : ""}>
            {todoNotice ?? reminderPreview}
          </span>
          <button type="button" onClick={onSave} disabled={isSavingTodo}>
            {isSavingTodo ? "加入中" : "加入待办"}
          </button>
        </footer>
      </section>
    </main>
  );
}
