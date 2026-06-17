import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  RefObject,
} from "react";
import { SelectionMarkIcon, SelectionCloseIcon } from "../icons/SelectionIcons";
import type { AiSelectionAction } from "../../types";

type SelectionPickerViewProps = {
  pickerMessage: string;
  showPickerActions: boolean;
  canUseCapture: boolean;
  isSavingMark: boolean;
  isSavingTodo: boolean;
  webSearchTemplateCount: number;
  primaryActions: AiSelectionAction[];
  overflowActions: AiSelectionAction[];
  showMoreActions: boolean;
  moreActionsRef: RefObject<HTMLDivElement | null>;
  moreActionsButtonRef: RefObject<HTMLButtonElement | null>;
  moreActionsMenuRef: RefObject<HTMLDivElement | null>;
  onShellMouseDown: (event: ReactMouseEvent<HTMLElement>) => void;
  onSaveSelectionMark: () => void | Promise<void>;
  onSearchSelectionText: () => void | Promise<void>;
  onOpenTodoTimePicker: () => void;
  onSelectAction: (action: AiSelectionAction) => void | Promise<void>;
  onToggleMoreActions: () => void;
  onMoreMenuKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
  onClose: () => void;
};

export function SelectionPickerView({
  pickerMessage,
  showPickerActions,
  canUseCapture,
  isSavingMark,
  isSavingTodo,
  webSearchTemplateCount,
  primaryActions,
  overflowActions,
  showMoreActions,
  moreActionsRef,
  moreActionsButtonRef,
  moreActionsMenuRef,
  onShellMouseDown,
  onSaveSelectionMark,
  onSearchSelectionText,
  onOpenTodoTimePicker,
  onSelectAction,
  onToggleMoreActions,
  onMoreMenuKeyDown,
  onClose,
}: SelectionPickerViewProps) {
  return (
    <main className="selectionAssistantShell picker" onMouseDown={onShellMouseDown}>
      <section className="selectionPickerPanel" aria-label="划词动作选择">
        {showPickerActions ? (
          <div className="selectionPickerActions" role="group" aria-label="划词动作">
            <button
              className="selectionPickerIconAction"
              type="button"
              onClick={onSaveSelectionMark}
              disabled={isSavingMark}
              aria-label="记录"
              title="保存当前划词原文"
            >
              <SelectionMarkIcon />
            </button>
            <button
              className="selectionPickerIconAction"
              type="button"
              onClick={onSearchSelectionText}
              disabled={!canUseCapture || webSearchTemplateCount === 0}
              aria-label="搜索"
              title="使用第一个搜索模板在浏览器中搜索"
            >
              🔍
            </button>
            <button
              type="button"
              onClick={onOpenTodoTimePicker}
              disabled={isSavingTodo}
              title="设置提醒时间并加入待办"
            >
              待办
            </button>
            {primaryActions.map((action) => (
              <button
                type="button"
                key={action.assistantId}
                onClick={() => onSelectAction(action)}
                disabled={!canUseCapture}
                title={action.assistantDescription || action.selectionLabel}
              >
                {action.selectionLabel}
              </button>
            ))}
            {overflowActions.length > 0 ? (
              <div className="selectionMoreActions" ref={moreActionsRef}>
                <button
                  type="button"
                  ref={moreActionsButtonRef}
                  aria-haspopup="menu"
                  aria-expanded={showMoreActions}
                  aria-label="更多助手"
                  onClick={onToggleMoreActions}
                  disabled={!canUseCapture}
                  title="更多助手"
                >
                  ...
                </button>
                {showMoreActions ? (
                  <div
                    className="selectionMoreMenu"
                    role="menu"
                    ref={moreActionsMenuRef}
                    onKeyDown={onMoreMenuKeyDown}
                  >
                    {overflowActions.map((action) => (
                      <button
                        type="button"
                        role="menuitem"
                        key={action.assistantId}
                        onClick={() => onSelectAction(action)}
                        title={action.assistantDescription || action.selectionLabel}
                      >
                        {action.selectionLabel}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <span className="selectionPickerStatus">{pickerMessage}</span>
        )}
        <button
          type="button"
          className="selectionPickerClose"
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          aria-label="关闭"
        >
          <SelectionCloseIcon />
        </button>
      </section>
    </main>
  );
}
