import React from "react";
import type { AiSelectionAction, AiSettingsTab } from "../../types/ai";
import type { NavMove } from "../../types/common";
import type { SelectionMark } from "../../types/todo";
import type { SettingsSection } from "../../types/settings";
import type { SortableKeyboardMove } from "../../hooks/useSortableList";
import { NumericStepper } from "../common/NumericStepper";
import { OrderControls } from "./shared/OrderControls";

type SettingsActionGroupProps = {
  ariaLabel: string;
  menuLabel: string;
  menuButtonClassName: string;
  visibleCount: number;
  actions: Array<{
    id: string;
    label: string;
    title?: string;
    className?: string;
    onClick: () => void;
  }>;
};

type SettingsEmptyProps = {
  title: string;
  detail: string;
  actions: Array<{
    id: string;
    label: string;
    onClick: () => void;
  }>;
};

type InlineRenameProps = {
  value: string;
  fallback: string;
  ariaLabel: string;
  onCommit: (value: string) => void;
};

type SelectionSectionProps = {
  // Components from App.tsx
  SettingsActionGroup: React.ComponentType<SettingsActionGroupProps>;
  SettingsEmpty: React.ComponentType<SettingsEmptyProps>;
  InlineRename: React.ComponentType<InlineRenameProps>;

  // Selection enabled
  selectionEnabled: boolean;
  toggleSelectionEnabled: () => void;
  captureSelectionManually: () => void;

  // Trigger mode
  selectionTriggerMode: string;
  updateSelectionTriggerMode: (mode: "ctrl_mouse") => void;

  // Selection marks
  selectionMarkLimitInput: string;
  selectionMarkLimit: number;
  setSelectionMarkLimitInput: (value: string) => void;
  integerFromInput: (input: string, fallback: number) => number;
  saveSelectionMarkLimit: () => void;
  clearSelectionMarks: () => void;
  selectionMarks: SelectionMark[];
  selectionMarksOpen: boolean;
  setSelectionMarksOpen: (open: boolean) => void;
  editSelectionMark: (mark: SelectionMark) => void;
  deleteSelectionMark: (mark: SelectionMark) => void;
  loadSelectionMarks: () => void;
  SELECTION_MARK_LIMIT_MIN: number;
  SELECTION_MARK_LIMIT_MAX: number;
  SELECTION_MARK_LIMIT_DEFAULT: number;

  // Todos
  clearCompletedTodos: () => void;

  // Selection actions (assistants)
  visibleSelectionActions: AiSelectionAction[];
  enabledAiModelBindings: any[];
  aiAssistants: any[];
  selectionActionRows: AiSelectionAction[];
  draggedSelectionActionId: string | null;
  setDraggedSelectionActionId: (id: string | null) => void;
  selectionActionKeyboardMove: SortableKeyboardMove<AiSelectionAction> | null;
  handleSelectionActionSortKeyDown: (event: React.KeyboardEvent<HTMLElement>, assistantId: string) => void;
  handleSelectionActionPointerEnter: (assistantId: string) => void;
  handleSelectionActionPointerDown: (event: React.PointerEvent<HTMLElement>, assistantId: string) => void;
  toggleSelectionAction: (action: AiSelectionAction, showInSelection: boolean) => void;
  updateSelectionActionLabel: (action: AiSelectionAction, selectionLabel: string) => void;
  moveSelectionAction: (assistantId: string, move: NavMove) => void;
  assistantIconLabel: (icon: string, language: string) => string;
  displayLanguage: string;
  setActiveSettingsSection: React.Dispatch<React.SetStateAction<SettingsSection>>;
  setActiveAiSettingsTab: React.Dispatch<React.SetStateAction<AiSettingsTab>>;
  focusSettingsTarget: (target: string) => void;
};

export function SelectionSection({
  SettingsActionGroup,
  SettingsEmpty,
  InlineRename,
  selectionEnabled,
  toggleSelectionEnabled,
  captureSelectionManually,
  selectionTriggerMode,
  updateSelectionTriggerMode,
  selectionMarkLimitInput,
  selectionMarkLimit,
  setSelectionMarkLimitInput,
  integerFromInput,
  saveSelectionMarkLimit,
  clearSelectionMarks,
  selectionMarks,
  selectionMarksOpen,
  setSelectionMarksOpen,
  editSelectionMark,
  deleteSelectionMark,
  loadSelectionMarks,
  SELECTION_MARK_LIMIT_MIN,
  SELECTION_MARK_LIMIT_MAX,
  SELECTION_MARK_LIMIT_DEFAULT,
  clearCompletedTodos,
  visibleSelectionActions,
  enabledAiModelBindings,
  aiAssistants,
  selectionActionRows,
  draggedSelectionActionId,
  setDraggedSelectionActionId,
  selectionActionKeyboardMove,
  handleSelectionActionSortKeyDown,
  handleSelectionActionPointerEnter,
  handleSelectionActionPointerDown,
  toggleSelectionAction,
  updateSelectionActionLabel,
  moveSelectionAction,
  assistantIconLabel,
  displayLanguage,
  setActiveSettingsSection,
  setActiveAiSettingsTab,
  focusSettingsTarget,
}: SelectionSectionProps) {
  return (
    <>
      <div className="settingsHeader">
        <strong>划词设置</strong>
        <small>控制划词触发方式、浮窗入口和每个助手在划词场景中的模型</small>
      </div>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>触发方式</strong>
          <small>开启后，按住 Ctrl 并用鼠标划词会弹出划词 AI 浮窗</small>
        </div>
        <div className="settingRow settingButtonRow">
          <span className="settingLabel">划词功能</span>
          <button
            className={selectionEnabled ? "sourceToggle active" : "sourceToggle"}
            type="button"
            aria-pressed={selectionEnabled}
            onClick={toggleSelectionEnabled}
          >
            {selectionEnabled ? "已开启" : "已关闭"}
          </button>
          <button className="sourceToggle" type="button" onClick={captureSelectionManually}>
            立即读取选区
          </button>
        </div>
        <div className="settingRow settingButtonRow">
          <span className="settingLabel">触发</span>
          <button
            className={
              selectionTriggerMode === "ctrl_mouse"
                ? "sourceToggle active"
                : "sourceToggle"
            }
            type="button"
            data-settings-focus="selectionTrigger"
            aria-pressed={selectionTriggerMode === "ctrl_mouse"}
            onClick={() => updateSelectionTriggerMode("ctrl_mouse")}
          >
            Ctrl + 鼠标划词
          </button>
        </div>
      </div>

      <div className="settingsSubsection">
        <div className="settingsHeader compact selectionMarksHeader">
          <span className="settingsHeaderText">
            <strong>划词记录</strong>
            <small>
              已载入 {selectionMarks.length} 条；通过 /mark 取回，不进入普通搜索
            </small>
          </span>
          <span className="selectionMarksHeaderActions">
            <button
              type="button"
              className={selectionMarksOpen ? "sourceToggle active" : "sourceToggle"}
              aria-expanded={selectionMarksOpen}
              data-settings-focus="selectionMarksSection"
              onClick={() => {
                const nextOpen = !selectionMarksOpen;
                setSelectionMarksOpen(nextOpen);
                if (nextOpen) {
                  loadSelectionMarks();
                }
              }}
            >
              {selectionMarksOpen ? "收起记录" : "管理记录"}
            </button>
            <button type="button" className="sourceToggle" onClick={loadSelectionMarks}>
              刷新
            </button>
          </span>
        </div>
        <div className="selectionMarksControlPanel">
          <div className="selectionMarksLimit">
            <NumericStepper
              focusId="selectionMarkLimit"
              label="记录上限"
              value={integerFromInput(selectionMarkLimitInput, selectionMarkLimit)}
              min={SELECTION_MARK_LIMIT_MIN}
              max={SELECTION_MARK_LIMIT_MAX}
              step={50}
              bigStep={250}
              presets={[
                { label: "100", value: 100 },
                { label: "300", value: 300 },
                { label: "1000", value: 1000 },
                { label: "5000", value: 5000 },
              ]}
              onChange={(limit) => setSelectionMarkLimitInput(String(limit))}
            />
            <button type="button" onClick={saveSelectionMarkLimit}>
              保存上限
            </button>
          </div>
          <SettingsActionGroup
            ariaLabel="划词记录危险操作"
            menuLabel="清空"
            menuButtonClassName="sourceToggle dangerToggle"
            visibleCount={0}
            actions={[
              {
                id: "clearSelectionMarks",
                label: "清空划词记录",
                title: "清空全部划词记录",
                className: "sourceToggle dangerToggle",
                onClick: clearSelectionMarks,
              },
            ]}
          />
        </div>
        <small className="settingsHint">
          支持 {SELECTION_MARK_LIMIT_MIN}-{SELECTION_MARK_LIMIT_MAX} 条，默认 {SELECTION_MARK_LIMIT_DEFAULT} 条；降低上限会确认后按最久未使用记录立即裁剪，置顶记录不会进入配置导出。
        </small>
        {selectionMarksOpen ? (
          <div className="selectionMarksManager" aria-label="划词记录管理">
            {selectionMarks.length > 0 ? (
              <div className="selectionMarksList">
                {selectionMarks.map((mark) => (
                  <div className="selectionMarkItem" key={mark.id}>
                    <span className="selectionMarkMeta">
                      <strong>{mark.sourceApp || "划词记录"}</strong>
                      <small>
                        使用 {mark.useCount} 次
                        {mark.lastUsedAt ? ` · ${mark.lastUsedAt.slice(0, 10)}` : ""}
                      </small>
                    </span>
                    <p>{mark.text}</p>
                    <span className="selectionMarkActions">
                      <button type="button" onClick={() => editSelectionMark(mark)}>
                        编辑
                      </button>
                      <button
                        type="button"
                        className="dangerButton"
                        onClick={() => deleteSelectionMark(mark)}
                      >
                        删除
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <SettingsEmpty
                title="暂无划词记录"
                detail="通过 Ctrl + 鼠标划词保存原文，或在搜索框输入 /mark 查看已保存记录。"
                actions={[
                  {
                    id: "reloadSelectionMarks",
                    label: "刷新列表",
                    onClick: loadSelectionMarks,
                  },
                ]}
              />
            )}
          </div>
        ) : null}
      </div>

      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>待办提醒</strong>
          <small>待办通过 /todo 管理；/todo new 可从搜索框新建提醒</small>
        </div>
        <div className="sourceToggles" aria-label="待办提醒操作">
          <SettingsActionGroup
            ariaLabel="待办提醒操作"
            menuLabel="清空待办"
            menuButtonClassName="sourceToggle dangerToggle"
            visibleCount={0}
            actions={[
              {
                id: "clearCompletedTodos",
                label: "清空已完成",
                title: "清空所有已完成待办",
                className: "sourceToggle dangerToggle",
                onClick: clearCompletedTodos,
              },
            ]}
          />
        </div>
        <small className="settingsHint">
          用法：/todo new 买牛奶 打开时间选择；/todo new 买牛奶 30m 会直接保存为 30 分钟后提醒。只有最后一个 10m、30m、2h、1d 这类时间 token 会被识别，中间出现的 30m 会保留在待办内容里。
        </small>
      </div>

      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>可用助手</strong>
          <small>
            已显示 {visibleSelectionActions.length} 个；浮窗默认展示前 5 个，其余通过横向滚动访问
          </small>
        </div>
        {enabledAiModelBindings.length === 0 ? (
          <SettingsEmpty
            title="划词助手缺少模型"
            detail="先在 AI 供应商模型里启用至少一个模型。"
            actions={[
              {
                id: "goProviders",
                label: "去供应商模型",
                onClick: () => {
                  setActiveSettingsSection("ai");
                  setActiveAiSettingsTab("providers");
                  focusSettingsTarget("aiBaseUrl");
                },
              },
            ]}
          />
        ) : null}
        {aiAssistants.length === 0 ? (
          <SettingsEmpty
            title="没有可用助手"
            detail="先到 AI 助手里创建并启用一个助手。"
            actions={[
              {
                id: "goAssistants",
                label: "去创建助手",
                onClick: () => {
                  setActiveSettingsSection("ai");
                  setActiveAiSettingsTab("assistants");
                  focusSettingsTarget("aiAssistantName");
                },
              },
            ]}
          />
        ) : null}
        <div className="aiSettingsList">
          {selectionActionRows.map((action, index) => {
            const isFirst = index === 0;
            const isLast = index === selectionActionRows.length - 1;
            const isKeyboardMoving =
              selectionActionKeyboardMove?.id === action.assistantId;
            return (
              <div
                className={[
                  "aiSettingsItem selectionActionItem sortableSettingsItem",
                  draggedSelectionActionId === action.assistantId ? "dragging" : "",
                  isKeyboardMoving ? "keyboardMoving" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                key={action.assistantId}
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) {
                    return;
                  }
                  handleSelectionActionSortKeyDown(event, action.assistantId);
                }}
                onPointerEnter={() =>
                  handleSelectionActionPointerEnter(action.assistantId)
                }
                onPointerUp={() => setDraggedSelectionActionId(null)}
              >
                <span
                  className="selectionActionHandle sortableHandle"
                  role="button"
                  tabIndex={0}
                  aria-label={`${action.assistantName} 排序手柄`}
                  aria-pressed={isKeyboardMoving}
                  onPointerDown={(event) =>
                    handleSelectionActionPointerDown(event, action.assistantId)
                  }
                  onKeyDown={(event) =>
                    handleSelectionActionSortKeyDown(event, action.assistantId)
                  }
                >
                  <span />
                  <span />
                  <span />
                </span>
                <label className="aiStreamToggle compact">
                  <input
                    type="checkbox"
                    checked={action.showInSelection}
                    disabled={!action.assistantEnabled}
                    onChange={(event) =>
                      toggleSelectionAction(action, event.target.checked)
                    }
                    aria-label="显示"
                  />
                </label>
                <span>
                  <strong>
                    {assistantIconLabel(action.assistantIcon, displayLanguage)}{" "}
                    {action.assistantName}
                  </strong>
                  <small>{action.assistantDescription || "无描述"}</small>
                </span>
                <InlineRename
                  value={action.selectionLabel}
                  fallback={action.assistantName}
                  ariaLabel={`${action.assistantName} 划词显示名称`}
                  onCommit={(selectionLabel) =>
                    updateSelectionActionLabel(action, selectionLabel)
                  }
                />
                <OrderControls
                  label={action.assistantName}
                  isFirst={isFirst}
                  isLast={isLast}
                  onMove={(move) => moveSelectionAction(action.assistantId, move)}
                />
              </div>
            );
          })}
        </div>
        <small className="settingsHint">
          系统提示词、助手说明和模型在 AI / 助手 中统一编辑；划词浮窗里切换模型会同步修改同一个助手模型。
        </small>
      </div>
    </>
  );
}
