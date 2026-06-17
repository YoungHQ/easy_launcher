import { useState, useEffect, useRef } from "react";
import type { DragEvent as ReactDragEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  PathInputAccept,
  PathInputAction,
  PathInputCarryIn,
  DroppedPathCandidate,
} from "../../../types/common";
import type { SettingsFocusTarget, PathValidationStatus } from "../../../types/settings";
import {
  pathInputAcceptLabel,
  shouldValidatePathInputValue,
  droppedPathCandidate,
  pathInputAcceptsValue,
} from "../../../utils/pathInputUtils";
import { focusFirstEnabledMenuButton, focusNextMenuButton } from "../../../utils/aiTemplateUtils";

type PathInputProps = {
  label: string;
  value: string;
  placeholder: string;
  accepts: PathInputAccept[];
  actions: PathInputAction[];
  carryIn?: PathInputCarryIn;
  droppable?: boolean;
  editable?: boolean;
  focusId?: SettingsFocusTarget;
  onChange?: (value: string) => void;
  onCommit: (value: string, source?: DroppedPathCandidate) => void | Promise<void>;
};

export function PathInput({
  label,
  value,
  placeholder,
  accepts,
  actions,
  carryIn,
  droppable = true,
  editable = false,
  focusId,
  onChange,
  onCommit,
}: PathInputProps) {
  const [dragState, setDragState] = useState<"idle" | "valid" | "invalid">("idle");
  const [dropMessage, setDropMessage] = useState("");
  const [dropFeedback, setDropFeedback] = useState("");
  const [pathWarning, setPathWarning] = useState<string | null>(null);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const actionsRef = useRef<HTMLSpanElement | null>(null);
  const actionsMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const actionsMenuRef = useRef<HTMLSpanElement | null>(null);
  const acceptsText = accepts.map(pathInputAcceptLabel).join(" / ");
  const acceptsKey = accepts.join("|");
  const canDrop = droppable && accepts.length > 0;
  const hasValue = value.trim().length > 0;
  const primaryAction = actions[0] ?? null;
  const overflowActions = actions.slice(1);

  useEffect(() => {
    setDropFeedback("");
    const trimmedValue = value.trim();
    const currentAccepts = acceptsKey.split("|").filter(Boolean) as PathInputAccept[];
    if (!shouldValidatePathInputValue(trimmedValue, currentAccepts)) {
      setPathWarning(null);
      return;
    }

    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      void invoke<PathValidationStatus>("validate_path_input", {
        path: trimmedValue,
        accepts: currentAccepts,
      })
        .then((status) => {
          if (!cancelled) {
            setPathWarning(status.ok ? null : status.message || "路径可能不可用");
          }
        })
        .catch(() => {
          if (!cancelled) {
            setPathWarning(null);
          }
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [acceptsKey, value]);

  useEffect(() => {
    if (!actionsMenuOpen) {
      return undefined;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (target && actionsRef.current?.contains(target)) {
        return;
      }

      setActionsMenuOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActionsMenuOpen(false);
      }
    }

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [actionsMenuOpen]);

  useEffect(() => {
    if (actionsMenuOpen) {
      focusFirstEnabledMenuButton(actionsMenuRef.current);
    }
  }, [actionsMenuOpen]);

  function handleActionsMenuKeyDown(event: ReactKeyboardEvent<HTMLSpanElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusNextMenuButton(actionsMenuRef.current, 1);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      focusNextMenuButton(actionsMenuRef.current, -1);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setActionsMenuOpen(false);
      window.setTimeout(() => actionsMenuButtonRef.current?.focus(), 0);
    }
  }

  function evaluateDrop(event: ReactDragEvent<HTMLElement>) {
    const candidate = droppedPathCandidate(event.dataTransfer);
    if (!candidate) {
      return { state: "invalid" as const, message: `仅支持拖入${acceptsText}` };
    }

    if (!pathInputAcceptsValue(candidate.value, accepts, candidate.kind)) {
      return { state: "invalid" as const, message: `类型不匹配，需要${acceptsText}` };
    }

    return {
      state: "valid" as const,
      message: hasValue ? "放下以替换当前值" : "放下以填入",
      candidate,
    };
  }

  function handleDragOver(event: ReactDragEvent<HTMLElement>) {
    event.preventDefault();
    const evaluation = evaluateDrop(event);
    setDropFeedback("");
    setDragState(evaluation.state);
    setDropMessage(evaluation.message);
    event.dataTransfer.dropEffect = evaluation.state === "valid" ? "copy" : "none";
  }

  function handleDragLeave(event: ReactDragEvent<HTMLElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setDragState("idle");
    setDropMessage("");
  }

  function handleDrop(event: ReactDragEvent<HTMLElement>) {
    event.preventDefault();
    const evaluation = evaluateDrop(event);
    setDragState("idle");
    setDropMessage("");
    if (evaluation.state !== "valid" || !evaluation.candidate) {
      setDropFeedback(evaluation.message);
      return;
    }

    setDropFeedback("");
    void onCommit(evaluation.candidate.value, evaluation.candidate);
  }

  const canUseCarryIn = Boolean(
    carryIn?.value && pathInputAcceptsValue(carryIn.value, accepts),
  );

  return (
    <div
      className={[
        "pathInput",
        canDrop && dragState === "valid" ? "droppable" : "",
        canDrop && dragState === "invalid" ? "blocked" : "",
        dragState === "idle" && (dropFeedback || pathWarning) ? "warning" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-settings-focus={focusId}
      onDragLeave={canDrop ? handleDragLeave : undefined}
      onDragOver={canDrop ? handleDragOver : undefined}
      onDrop={canDrop ? handleDrop : undefined}
    >
      <span className="pathInputLabel">{label}</span>
      <input
        aria-label={label}
        readOnly={!editable}
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
        onBlur={(event) => {
          if (editable) {
            void onCommit(event.currentTarget.value);
          }
        }}
        onKeyDown={(event) => {
          if (!editable) {
            return;
          }

          if (event.key === "Enter") {
            event.preventDefault();
            void onCommit(event.currentTarget.value);
            event.currentTarget.blur();
          }
        }}
        placeholder={placeholder}
        title={pathWarning ? `${value || placeholder}\n${pathWarning}` : value || placeholder}
      />
      <span className="pathInputActions" ref={actionsRef}>
        {carryIn ? (
          <button
            type="button"
            className="secondaryButton"
            disabled={!canUseCarryIn}
            title={canUseCarryIn ? carryIn.detail : carryIn.disabledReason}
            onClick={() => {
              if (carryIn.value) {
                void onCommit(carryIn.value);
              }
            }}
          >
            带入
          </button>
        ) : null}
        {primaryAction ? (
          <button type="button" key={primaryAction.id} onClick={primaryAction.onClick}>
            {primaryAction.label}
          </button>
        ) : null}
        {overflowActions.length > 0 ? (
          <span className="pathInputMoreActions">
            <button
              type="button"
              ref={actionsMenuButtonRef}
              className="secondaryButton"
              aria-haspopup="menu"
              aria-expanded={actionsMenuOpen}
              onClick={() => setActionsMenuOpen((shown) => !shown)}
              title="更多路径操作"
            >
              更多
            </button>
            {actionsMenuOpen ? (
              <span
                className="pathInputMoreMenu"
                role="menu"
                ref={actionsMenuRef}
                onKeyDown={handleActionsMenuKeyDown}
              >
                {overflowActions.map((action) => (
                  <button
                    type="button"
                    role="menuitem"
                    key={action.id}
                    onClick={() => {
                      setActionsMenuOpen(false);
                      void action.onClick();
                    }}
                  >
                    {action.label}
                  </button>
                ))}
              </span>
            ) : null}
          </span>
        ) : null}
      </span>
      <small className="pathInputHint">
        {dragState === "idle"
          ? dropFeedback ||
            pathWarning ||
            carryIn?.disabledReason ||
            (canDrop ? `可选择、拖入或带入${acceptsText}` : "只读路径，可使用右侧操作")
          : dropMessage}
      </small>
    </div>
  );
}
