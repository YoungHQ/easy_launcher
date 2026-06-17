import { useState, useEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { ShortcutRecorderTarget } from "../../../types/common";
import type { SettingsFocusTarget } from "../../../types/settings";
import { errorMessage } from "../../../utils/errorMessage";
import {
  shortcutValidationMessage,
  shortcutMigrationSuggestion,
  shortcutLabelFromKeyboardEvent,
} from "../../../utils/shortcutUtils";

type ShortcutRecorderProps = {
  target: ShortcutRecorderTarget;
  value: string;
  defaultValue: string;
  focusId: SettingsFocusTarget;
  conflictMessage: string | null;
  onChange: (value: string) => void;
  onDefault: () => void | Promise<void>;
  onSave: () => void | Promise<void>;
  onApplySuggestion: (value: string) => void | Promise<void>;
};

export function ShortcutRecorder({
  target,
  value,
  defaultValue,
  focusId,
  conflictMessage,
  onChange,
  onDefault,
  onSave,
  onApplySuggestion,
}: ShortcutRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [message, setMessage] = useState("点击录制后按下组合键");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const validationMessage = shortcutValidationMessage(value);
  const migrationSuggestion = recording ? null : shortcutMigrationSuggestion(value);
  const inlineError = recording ? null : conflictMessage ?? (migrationSuggestion ? null : validationMessage);
  const saveDisabled = Boolean(conflictMessage ?? validationMessage);

  async function beginRecording() {
    setRecording(true);
    setMessage("按下快捷键组合，Esc 取消");
    window.setTimeout(() => inputRef.current?.focus(), 0);
    try {
      await invoke("begin_shortcut_recording", { target });
    } catch (error) {
      setMessage(`${errorMessage(error, "无法临时注销全局快捷键")}；仍可尝试页面内录制`);
    }
  }

  async function finishRecording(nextMessage = "已结束录制") {
    setRecording(false);
    setMessage(nextMessage);
    try {
      await invoke("finish_shortcut_recording", { target });
    } catch {
      // Browser preview or already-restored shortcut; the saved path still goes
      // through backend registration.
    }
  }

  function handleCapturedKey(event: KeyboardEvent | ReactKeyboardEvent<HTMLInputElement>) {
    if (!recording) {
      return false;
    }

    event.preventDefault();
    event.stopPropagation();

    if (event.key === "Escape") {
      void finishRecording("已取消录制");
      return true;
    }

    const captured = shortcutLabelFromKeyboardEvent(event);
    if (!captured.value) {
      setMessage(captured.error ?? "继续按下主键");
      return true;
    }

    onChange(captured.value);
    void finishRecording(`已捕获 ${captured.value}，确认后保存`);
    return true;
  }

  useEffect(() => {
    if (!recording) {
      return;
    }

    const handleWindowKeyDown = (event: KeyboardEvent) => {
      handleCapturedKey(event);
    };

    // Listen to native Alt+Space events forwarded from Rust WndProc
    const handleNativeShortcutKey = (event: { payload: { key: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean } }) => {
      const syntheticEvent = {
        key: event.payload.key,
        ctrlKey: event.payload.ctrlKey,
        altKey: event.payload.altKey,
        shiftKey: event.payload.shiftKey,
        metaKey: event.payload.metaKey,
        preventDefault: () => {},
        stopPropagation: () => {},
      } as KeyboardEvent;
      handleCapturedKey(syntheticEvent);
    };

    window.addEventListener("keydown", handleWindowKeyDown, true);
    const unlistenPromise = listen("shortcut-recorder-key", handleNativeShortcutKey);

    return () => {
      window.removeEventListener("keydown", handleWindowKeyDown, true);
      void unlistenPromise.then((fn) => fn());
    };
  }, [recording, target]);

  useEffect(() => {
    return () => {
      if (recording) {
        void invoke("finish_shortcut_recording", { target });
      }
    };
  }, [recording, target]);

  return (
    <div className={recording ? "shortcutRecorder recording" : "shortcutRecorder"}>
      <input
        ref={inputRef}
        data-settings-focus={focusId}
        aria-label={target === "launcher" ? "主快捷键" : "AI 快捷键"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (!handleCapturedKey(event) && event.key === "Enter") {
            event.preventDefault();
            void onSave();
          }
        }}
        placeholder={defaultValue}
      />
      <button type="button" onClick={recording ? () => finishRecording("已取消录制") : beginRecording}>
        {recording ? "取消" : "录制"}
      </button>
      <button
        type="button"
        className="secondaryButton"
        title="恢复默认并应用"
        onClick={onDefault}
      >
        默认
      </button>
      <button type="button" disabled={saveDisabled} onClick={onSave}>
        应用
      </button>
      <small className={inlineError ? "shortcutRecorderHint error" : "shortcutRecorderHint"}>
        {inlineError ?? message}
      </small>
      {migrationSuggestion ? (
        <small className="shortcutRecorderMigration">
          <span>
            检测到旧格式，可规范化为 <code>{migrationSuggestion}</code>
          </span>
          <button type="button" onClick={() => onApplySuggestion(migrationSuggestion)}>
            应用规范格式
          </button>
        </small>
      ) : null}
    </div>
  );
}
