import React from "react";
import type {
  CustomCommand,
  CustomCommandDraft,
  CustomCommandExecutionPolicy,
  CustomCommandShell,
} from "../../types/settings";
import type { ConflictSource, ConflictBadgeItem } from "../../types/common";

type SettingsActionGroupProps = {
  ariaLabel: string;
  visibleCount: number;
  actions: Array<{
    id: string;
    label: string;
    title?: string;
    className?: string;
    disabled?: boolean;
    onClick: () => void;
  }>;
};

type ConflictBadgeProps = {
  items: ConflictBadgeItem[];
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

type CommandsSectionProps = {
  // Components
  SettingsActionGroup: React.ComponentType<SettingsActionGroupProps>;
  ConflictBadge: React.ComponentType<ConflictBadgeProps>;
  SettingsEmpty: React.ComponentType<SettingsEmptyProps>;

  // Custom commands
  customCommands: CustomCommand[];
  customCommandDraft: CustomCommandDraft;
  setCustomCommandDraft: React.Dispatch<React.SetStateAction<CustomCommandDraft>>;
  handleCustomCommandEditorKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  customCommandNameHasBlockingConflict: boolean;
  saveCustomCommand: () => void;
  resetCustomCommandDraft: (message: string) => void;
  conflictBadgeItems: (sources: ConflictSource[]) => ConflictBadgeItem[];
  customCommandNameConflicts: ConflictSource[];
  customCommandDraftStatus: string;
  customCommandDraftChanged: boolean;
  editCustomCommand: (command: CustomCommand) => void;
  deleteCustomCommand: (command: CustomCommand) => void;
  focusSettingsTarget: (target: string) => void;
};

function customCommandSummary(command: CustomCommand): string {
  const shell = command.shell ?? "cmd";
  const windowMode = command.keepWindow ?? true ? "保持窗口" : "执行完关闭";
  const firstLine = command.target.split(/\r?\n/).find((line) => line.trim())?.trim() ?? "";
  return `${shell} · ${windowMode}${firstLine ? ` · ${firstLine}` : ""}`;
}

export function CommandsSection({
  SettingsActionGroup,
  ConflictBadge,
  SettingsEmpty,
  customCommands,
  customCommandDraft,
  setCustomCommandDraft,
  handleCustomCommandEditorKeyDown,
  customCommandNameHasBlockingConflict,
  saveCustomCommand,
  resetCustomCommandDraft,
  conflictBadgeItems,
  customCommandNameConflicts,
  customCommandDraftStatus,
  customCommandDraftChanged,
  editCustomCommand,
  deleteCustomCommand,
  focusSettingsTarget,
}: CommandsSectionProps) {
  const scriptCommands = customCommands.filter((command) => command.commandType === "script");
  const shell = customCommandDraft.shell ?? "cmd";
  const keepWindow = customCommandDraft.keepWindow ?? true;

  return (
    <>
      <div className="settingsHeader" data-settings-focus="commandsSection">
        <strong>脚本命令</strong>
        <small>{scriptCommands.length} 个脚本入口</small>
      </div>
      <div className="customCommandPane">
        <div className="scriptCommandIntro">
          <span>
            <strong>保存一段常用命令</strong>
            <small>通过搜索直接运行，输出留在系统 Shell 窗口里。</small>
          </span>
          <div className="scriptCommandBadges" aria-label="脚本命令特性">
            <span>cmd</span>
            <span>PowerShell</span>
            <span>pwsh</span>
          </div>
        </div>
        <div className="customCommandEditor scriptCommandEditor">
          <div className="scriptCommandNameLine">
            <label>
              <span>名称</span>
              <input
                data-settings-focus="commandName"
                aria-label="脚本命令名称"
                value={customCommandDraft.name}
                onChange={(event) =>
                  setCustomCommandDraft((current) => ({
                    ...current,
                    name: event.target.value,
                    commandType: "script",
                  }))
                }
                onKeyDown={handleCustomCommandEditorKeyDown}
                placeholder="例如：构建项目"
              />
            </label>
            <label>
              <span>Shell</span>
              <select
                value={shell}
                onChange={(event) =>
                  setCustomCommandDraft((current) => ({
                    ...current,
                    commandType: "script",
                    shell: event.target.value as CustomCommandShell,
                    executionPolicy:
                      event.target.value === "cmd"
                        ? null
                        : current.executionPolicy ?? "remoteSigned",
                  }))
                }
              >
                <option value="cmd">cmd</option>
                <option value="powershell">PowerShell</option>
                <option value="pwsh">pwsh</option>
              </select>
            </label>
            <label>
              <span>窗口</span>
              <select
                value={keepWindow ? "keep" : "close"}
                onChange={(event) =>
                  setCustomCommandDraft((current) => ({
                    ...current,
                    commandType: "script",
                    keepWindow: event.target.value === "keep",
                  }))
                }
              >
                <option value="keep">保持窗口</option>
                <option value="close">执行完关闭</option>
              </select>
            </label>
            {shell !== "cmd" ? (
              <label>
                <span>策略</span>
                <select
                  value={customCommandDraft.executionPolicy ?? "remoteSigned"}
                  onChange={(event) =>
                    setCustomCommandDraft((current) => ({
                      ...current,
                      commandType: "script",
                      executionPolicy: event.target.value as CustomCommandExecutionPolicy,
                    }))
                  }
                >
                  <option value="default">系统默认</option>
                  <option value="remoteSigned">RemoteSigned</option>
                  <option value="bypass">Bypass</option>
                </select>
              </label>
            ) : null}
          </div>
          <label className="scriptCommandBody">
            <span>脚本内容</span>
            <textarea
              className="customCommandScriptInput"
              data-settings-focus="commandTarget"
              aria-label="脚本内容"
              value={customCommandDraft.target}
              onChange={(event) =>
                setCustomCommandDraft((current) => ({
                  ...current,
                  commandType: "script",
                  target: event.target.value,
                }))
              }
              placeholder="cd /d D:\project&#10;npm run build"
              rows={7}
            />
          </label>
          <div className="scriptCommandFooter">
            <small className="settingsHint">
              工作目录可写在第一行：<code>cd /d D:\project</code> 或{" "}
              <code>Set-Location "D:\project"</code>
            </small>
            <SettingsActionGroup
              ariaLabel="自定义命令编辑操作"
              visibleCount={1}
              actions={[
                {
                  id: "saveCommand",
                  label: customCommandDraft.id ? "更新" : "新增",
                  disabled: customCommandNameHasBlockingConflict,
                  onClick: saveCustomCommand,
                },
                ...(customCommandDraft.id
                  ? [
                      {
                        id: "cancelCommandEdit",
                        label: "取消编辑",
                        className: "secondaryButton",
                        onClick: () => resetCustomCommandDraft("已取消编辑"),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>
        <ConflictBadge items={conflictBadgeItems(customCommandNameConflicts)} />
        {customCommandDraftStatus ? (
          <small
            className={
              customCommandDraftChanged
                ? "settingsHint draftStatus dirty"
                : "settingsHint draftStatus"
            }
          >
            {customCommandDraftStatus}
          </small>
        ) : null}

        {scriptCommands.length > 0 ? (
          <div className="customCommandList">
            {scriptCommands.map((command) => (
              <div
                className={
                  customCommandDraft.id === command.id
                    ? "customCommandItem editing"
                    : "customCommandItem"
                }
                key={command.id}
              >
                <span>
                  <strong>{command.name}</strong>
                  <small>
                    {customCommandSummary(command)}
                  </small>
                </span>
                <button type="button" onClick={() => editCustomCommand(command)}>
                  编辑
                </button>
                <button
                  type="button"
                  className="dangerButton"
                  onClick={() => deleteCustomCommand(command)}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        ) : (
          <SettingsEmpty
            title="暂无脚本命令"
            detail="添加一段常用脚本后，就能像启动应用一样从搜索框运行。"
            actions={[
              {
                id: "addCommand",
                label: "添加脚本",
                onClick: () => focusSettingsTarget("commandName"),
              },
              {
                id: "focusTarget",
                label: "写脚本",
                onClick: () => focusSettingsTarget("commandTarget"),
              },
            ]}
          />
        )}
      </div>
    </>
  );
}
