import type { TodoDraft } from "../../types";
import {
  todoDraftReminderPreview,
  todoTimePresetOptions,
} from "../../utils/todoUtils";

type TodoDraftPanelProps = {
  draft: TodoDraft;
  onDraftChange: (draft: TodoDraft) => void;
  onCancel: () => void;
  onSave: () => void | Promise<void>;
};

export function TodoDraftPanel({
  draft,
  onDraftChange,
  onCancel,
  onSave,
}: TodoDraftPanelProps) {
  function updateDraft(nextDraft: Partial<TodoDraft>) {
    onDraftChange({ ...draft, ...nextDraft, notice: null });
  }

  return (
    <section className="todoDraftPanel" aria-label="新建待办提醒">
      <header className="selectionTodoHeader">
        <span>
          <strong>新建待办</strong>
          <small>/todo new 内容 30m 会直接保存；没有时间时在这里选择</small>
        </span>
        <button type="button" onClick={onCancel}>
          取消
        </button>
      </header>
      <input
        className="todoDraftTextInput"
        aria-label="待办内容"
        value={draft.text}
        onChange={(event) => updateDraft({ text: event.target.value })}
      />
      <div className="selectionTodoPresets" role="group" aria-label="提醒时间">
        {todoTimePresetOptions().map((option) => (
          <button
            key={option.id}
            type="button"
            className={draft.preset === option.id ? "active" : ""}
            onClick={() => updateDraft({ preset: option.id })}
          >
            <strong>{option.label}</strong>
            <small>{option.detail}</small>
          </button>
        ))}
      </div>
      {draft.preset === "custom" ? (
        <div className="selectionTodoCustom">
          <input
            aria-label="提醒日期"
            type="date"
            value={draft.customDate}
            onChange={(event) => updateDraft({ customDate: event.target.value })}
          />
          <input
            aria-label="提醒时间"
            type="time"
            value={draft.customTime}
            onChange={(event) => updateDraft({ customTime: event.target.value })}
          />
        </div>
      ) : null}
      <footer className="selectionTodoFooter">
        <span className={draft.notice ? "selectionInlineError" : ""}>
          {draft.notice ??
            todoDraftReminderPreview(draft.preset, draft.customDate, draft.customTime)}
        </span>
        <button type="button" onClick={onSave} disabled={draft.saving}>
          {draft.saving ? "加入中" : "加入待办"}
        </button>
      </footer>
    </section>
  );
}
