import React from "react";
import type { LanguagePreference } from "../../i18n/language";

type LanguageOption = "system" | "zh-CN" | "en-US";

type SegmentedControlProps<T> = {
  ariaLabel: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
};

type ShortcutRecorderProps = {
  target: "launcher" | "ai";
  value: string;
  defaultValue: string;
  focusId: string;
  conflictMessage: string | null;
  onChange: (value: string) => void;
  onDefault: () => void;
  onSave: () => void;
  onApplySuggestion: (shortcut: string) => void;
};

type GeneralSectionProps = {
  // Components
  SegmentedControl: React.ComponentType<SegmentedControlProps<LanguageOption>>;
  ShortcutRecorder: React.ComponentType<ShortcutRecorderProps>;

  // Status & backend
  backendMessage: string;
  pingBackend: () => void;
  storageStatus: { initialized: boolean } | null;
  storedShortcut: string;
  shortcutStatus: { message: string };
  aiShortcutStatus: { message: string };

  // Main shortcut
  shortcutInput: string;
  DEFAULT_LAUNCHER_SHORTCUT: string;
  shortcutConflictMessage: (target: "launcher" | "ai", value: string) => string | null;
  setShortcutInput: (value: string) => void;
  restoreDefaultShortcut: (target: "launcher" | "ai") => void;
  saveLauncherShortcut: () => void;
  applyShortcut: (target: "launcher" | "ai", shortcut: string, message: string) => void;

  // Quick launch
  doubleAltEnabled: boolean;
  toggleDoubleAlt: () => void;

  // Startup
  startupEnabled: boolean;
  toggleStartup: () => void;

  // Language
  languageOption: LanguageOption;
  updateLanguageOption: (option: LanguageOption) => void;

  // AI shortcut
  aiShortcutInput: string;
  DEFAULT_AI_SHORTCUT: string;
  setAiShortcutInput: (value: string) => void;
  saveAiShortcut: () => void;
};

export function GeneralSection({
  SegmentedControl,
  ShortcutRecorder,
  backendMessage,
  pingBackend,
  storageStatus,
  storedShortcut,
  shortcutStatus,
  aiShortcutStatus,
  shortcutInput,
  DEFAULT_LAUNCHER_SHORTCUT,
  shortcutConflictMessage,
  setShortcutInput,
  restoreDefaultShortcut,
  saveLauncherShortcut,
  applyShortcut,
  doubleAltEnabled,
  toggleDoubleAlt,
  startupEnabled,
  toggleStartup,
  languageOption,
  updateLanguageOption,
  aiShortcutInput,
  DEFAULT_AI_SHORTCUT,
  setAiShortcutInput,
  saveAiShortcut,
}: GeneralSectionProps) {
  return (
    <>
      <div className="settingsHeader">
        <strong>通用设置</strong>
        <small>搜索入口、启动方式和本机状态</small>
      </div>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>状态</strong>
          <small>{backendMessage}</small>
        </div>
        <div className="sourceToggles" aria-label="状态检查">
          <button className="sourceToggle" type="button" onClick={pingBackend}>
            检查后端
          </button>
        </div>
        <small className="settingsHint">
          {storageStatus?.initialized ? `SQLite 已初始化：${storedShortcut}` : "SQLite 未验证"}
          {" · "}
          {shortcutStatus.message}
          {" · "}
          {aiShortcutStatus.message}
        </small>
      </div>
      <div className="settingRow shortcutRecorderRow">
        <span className="settingLabel">主快捷键</span>
        <ShortcutRecorder
          target="launcher"
          value={shortcutInput}
          defaultValue={DEFAULT_LAUNCHER_SHORTCUT}
          focusId="shortcut"
          conflictMessage={shortcutConflictMessage("launcher", shortcutInput)}
          onChange={setShortcutInput}
          onDefault={() => restoreDefaultShortcut("launcher")}
          onSave={saveLauncherShortcut}
          onApplySuggestion={(shortcut) =>
            applyShortcut("launcher", shortcut, "主快捷键已规范化")
          }
        />
      </div>
      <div className="settingRow settingButtonRow">
        <span className="settingLabel">快速唤起</span>
        <button
          className={doubleAltEnabled ? "sourceToggle active" : "sourceToggle"}
          type="button"
          aria-pressed={doubleAltEnabled}
          onClick={toggleDoubleAlt}
        >
          双击 Alt{doubleAltEnabled ? "开" : "关"}
        </button>
      </div>
      <div className="settingRow systemButtonRow">
        <span className="settingLabel">系统</span>
        <div className="systemButtonGroup">
          <button
            className={startupEnabled ? "sourceToggle active" : "sourceToggle"}
            type="button"
            aria-pressed={startupEnabled}
            onClick={toggleStartup}
          >
            开机自启动{startupEnabled ? "开" : "关"}
          </button>
        </div>
      </div>
      <div className="settingRow shortcutRow">
        <span className="settingLabel">语言</span>
        <SegmentedControl
          ariaLabel="显示语言"
          value={languageOption}
          options={[
            { value: "system", label: "跟随系统" },
            { value: "zh-CN", label: "中文" },
            { value: "en-US", label: "English" },
          ]}
          onChange={(option: LanguageOption) => updateLanguageOption(option)}
        />
      </div>
      <small className="settingsHint">
        默认跟随系统；系统语言不是中文时显示英文界面。
      </small>
      <small className="settingsHint">
        应用设置后仅影响界面展示文案，不会修改快捷键、命令或已有常用英语。
      </small>
      <div className="settingRow shortcutRecorderRow">
        <span className="settingLabel">AI 快捷键</span>
        <ShortcutRecorder
          target="ai"
          value={aiShortcutInput}
          defaultValue={DEFAULT_AI_SHORTCUT}
          focusId="aiShortcut"
          conflictMessage={shortcutConflictMessage("ai", aiShortcutInput)}
          onChange={setAiShortcutInput}
          onDefault={() => restoreDefaultShortcut("ai")}
          onSave={saveAiShortcut}
          onApplySuggestion={(shortcut) =>
            applyShortcut("ai", shortcut, "AI 快捷键已规范化")
          }
        />
      </div>
      <small className="settingsHint">{aiShortcutStatus.message}</small>
    </>
  );
}
