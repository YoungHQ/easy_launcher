import React from "react";
import type {
  SlashBoardScope,
  SlashBoardScopeSetting,
  ConflictSource,
  ConflictBadgeItem,
} from "../../types/common";
import type { SortableKeyboardMove } from "../../hooks/useSortableList";

type ConflictBadgeProps = {
  items: ConflictBadgeItem[];
};

type SlashBoardScopeItem = {
  id: SlashBoardScope;
  label: string;
  title: string;
  subtitle: string;
};

type SlashBoardSectionProps = {
  // Components from App.tsx
  ConflictBadge: React.ComponentType<ConflictBadgeProps>;

  // Tool menu alias
  toolMenuAlias: string;
  setToolMenuAlias: (alias: string) => void;
  saveToolMenuAlias: () => void;
  toolAliasHasBlockingConflict: boolean;
  toolAliasConflicts: ConflictSource[];
  conflictBadgeItems: (sources: ConflictSource[]) => ConflictBadgeItem[];
  slashBoardAliasPresets: string[];

  // Slash Board scope settings
  slashBoardScopeSettings: SlashBoardScopeSetting[];
  slashBoardScopes: SlashBoardScopeItem[];
  draggedSlashBoardScope: SlashBoardScope | null;
  setDraggedSlashBoardScope: React.Dispatch<React.SetStateAction<SlashBoardScope | null>>;
  slashBoardKeyboardMove: SortableKeyboardMove<SlashBoardScopeSetting, SlashBoardScope> | null;
  resetSlashBoardScopeSettings: () => void;
  slashBoardScopeSettingsEqual: (a: SlashBoardScopeSetting[], b: SlashBoardScopeSetting[]) => boolean;
  defaultSlashBoardScopeSettings: SlashBoardScopeSetting[];
  updateSlashBoardScopeVisibility: (scopeId: SlashBoardScope, visible: boolean) => void;
  moveSlashBoardScope: (scopeId: SlashBoardScope, direction: "up" | "down") => void;
  handleSlashBoardScopePointerDown: (event: React.PointerEvent<HTMLElement>, scopeId: SlashBoardScope) => void;
  handleSlashBoardScopePointerEnter: (targetId: SlashBoardScope) => void;
  handleSlashBoardScopeSortKeyDown: (event: React.KeyboardEvent<HTMLElement>, scopeId: SlashBoardScope) => void;
};

export function SlashBoardSection({
  ConflictBadge,
  toolMenuAlias,
  setToolMenuAlias,
  saveToolMenuAlias,
  toolAliasHasBlockingConflict,
  toolAliasConflicts,
  conflictBadgeItems,
  slashBoardAliasPresets,
  slashBoardScopeSettings,
  slashBoardScopes,
  draggedSlashBoardScope,
  setDraggedSlashBoardScope,
  slashBoardKeyboardMove,
  resetSlashBoardScopeSettings,
  slashBoardScopeSettingsEqual,
  defaultSlashBoardScopeSettings,
  updateSlashBoardScopeVisibility,
  moveSlashBoardScope,
  handleSlashBoardScopePointerDown,
  handleSlashBoardScopePointerEnter,
  handleSlashBoardScopeSortKeyDown,
}: SlashBoardSectionProps) {
  return (
    <>
      <div className="settingsHeader" data-settings-focus="slashBoardSection">
        <strong>Slash Board 菜单</strong>
        <small>快捷入口分类和排序</small>
      </div>
      <div className="configGuide">
        <span>
          <strong>快捷入口</strong>
          输入 <code>{toolMenuAlias || "/"}</code> 打开 Slash Board 菜单，展示命令、短语、网页搜索、工具和最近打开等分类。
        </span>
        <span>
          <strong>分类跳转</strong>
          选择某个分类后，可直接查看该分类下的所有内容；也可以输入 <code>{toolMenuAlias || "/"}cmd</code>、<code>{toolMenuAlias || "/"}text</code>、<code>{toolMenuAlias || "/"}mark</code> 等快速进入。
        </span>
      </div>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>快捷入口 Alias</strong>
          <small>
            默认 /；保存后输入该 alias 会显示命令、短语、网页搜索、工具和最近打开分类
          </small>
        </div>
        <div className="settingRow shortcutRow">
          <span className="settingLabel">Alias</span>
          <input
            data-settings-focus="toolAlias"
            aria-label="快捷入口 Alias"
            value={toolMenuAlias}
            onChange={(event) => setToolMenuAlias(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void saveToolMenuAlias();
              }
            }}
            placeholder="/"
          />
          <button
            type="button"
            onClick={saveToolMenuAlias}
            disabled={toolAliasHasBlockingConflict}
          >
            应用
          </button>
        </div>
        <div className="templatePicker compact" aria-label="Alias 推荐值">
          <span>推荐</span>
          {slashBoardAliasPresets.map((preset) => (
            <button
              type="button"
              key={preset}
              onClick={() => setToolMenuAlias(preset)}
            >
              {preset}
            </button>
          ))}
        </div>
        <ConflictBadge items={conflictBadgeItems(toolAliasConflicts)} />
        <small className="settingsHint">
          不能包含空格，也不能使用 enc、dec、pwd、time 或 tools，避免和搜索词或短指令冲突。
        </small>
        <div className="slashBoardSettings" aria-label="Slash Board 菜单" data-settings-focus="slashBoardMenu">
          <div className="slashBoardSettingsHeader">
            <span>
              <strong>分类菜单</strong>
              <small>按住三横线拖拽排序，勾选控制显示</small>
            </span>
            <button
              type="button"
              className="secondaryButton"
              onClick={resetSlashBoardScopeSettings}
              disabled={slashBoardScopeSettingsEqual(
                slashBoardScopeSettings,
                defaultSlashBoardScopeSettings,
              )}
            >
              恢复默认
            </button>
          </div>
          <div className="slashBoardSettingsList">
            {slashBoardScopeSettings.map((setting, index) => {
              const scope = slashBoardScopes.find((item) => item.id === setting.id);
              if (!scope) {
                return null;
              }
              const visibleCount = slashBoardScopeSettings.filter(
                (item) => item.visible,
              ).length;
              const cannotHide = setting.visible && visibleCount <= 1;
              const isFirst = index === 0;
              const isLast = index === slashBoardScopeSettings.length - 1;
              const isKeyboardMoving = slashBoardKeyboardMove?.id === setting.id;

              return (
                <div
                  className={[
                    "slashBoardSettingsItem sortableSettingsItem",
                    draggedSlashBoardScope === setting.id ? "dragging" : "",
                    isKeyboardMoving ? "keyboardMoving" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  key={setting.id}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) {
                      return;
                    }
                    handleSlashBoardScopeSortKeyDown(event, setting.id);
                  }}
                  onPointerEnter={() =>
                    handleSlashBoardScopePointerEnter(setting.id)
                  }
                  onPointerUp={() => setDraggedSlashBoardScope(null)}
                >
                  <span className="slashBoardSettingsOrder">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <label>
                    <input
                      type="checkbox"
                      checked={setting.visible}
                      disabled={cannotHide}
                      onChange={(event) =>
                        updateSlashBoardScopeVisibility(
                          setting.id,
                          event.target.checked,
                        )
                      }
                    />
                    <span>{scope.label}</span>
                    <small>{scope.subtitle}</small>
                  </label>
                  <span className="slashBoardSettingsActions">
                    <button
                      type="button"
                      aria-label={`${scope.label} 上移`}
                      title="上移"
                      disabled={isFirst}
                      onClick={() => moveSlashBoardScope(setting.id, "up")}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`${scope.label} 下移`}
                      title="下移"
                      disabled={isLast}
                      onClick={() => moveSlashBoardScope(setting.id, "down")}
                    >
                      ↓
                    </button>
                  </span>
                  <span
                    className="slashBoardSettingsHandle sortableHandle"
                    role="button"
                    tabIndex={0}
                    aria-label={`${scope.label} 排序手柄`}
                    aria-pressed={isKeyboardMoving}
                    onPointerDown={(event) =>
                      handleSlashBoardScopePointerDown(event, setting.id)
                    }
                    onKeyDown={(event) =>
                      handleSlashBoardScopeSortKeyDown(event, setting.id)
                    }
                  >
                    <span />
                    <span />
                    <span />
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
