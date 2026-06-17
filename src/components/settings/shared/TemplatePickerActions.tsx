import { useState, useEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { TemplatePickerAction } from "../../../types/common";
import {
  templatePickerRecentSettingKey,
  parseTemplatePickerRecentSetting,
  serializeTemplatePickerRecentSetting,
  focusFirstEnabledMenuButton,
  focusNextMenuButton,
} from "../../../utils/aiTemplateUtils";

const TEMPLATE_PICKER_RECENT_LIMIT = 4;
const templatePickerRecentMemory = new Map<string, string[]>();

export function TemplatePickerActions({
  label,
  ariaLabel,
  actions,
  compact = false,
  recentKey,
  visibleCount = 3,
}: {
  label: string;
  ariaLabel: string;
  actions: TemplatePickerAction[];
  compact?: boolean;
  recentKey?: string;
  visibleCount?: number;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [recentActionIds, setRecentActionIds] = useState<string[]>(() =>
    recentKey ? (templatePickerRecentMemory.get(recentKey) ?? []) : [],
  );
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLSpanElement | null>(null);
  const visibleActions: TemplatePickerAction[] = [];
  const overflowActions: TemplatePickerAction[] = [];
  let visibleSlotsUsed = 0;

  actions.forEach((action) => {
    if (action.pinned || visibleSlotsUsed < visibleCount) {
      visibleActions.push(action);
      if (!action.pinned) {
        visibleSlotsUsed += 1;
      }
      return;
    }

    overflowActions.push(action);
  });
  const actionById = new Map(actions.map((action) => [action.id, action]));
  const visibleActionIds = new Set(visibleActions.map((action) => action.id));
  const recentActions: TemplatePickerAction[] = [];
  recentActionIds.forEach((actionId) => {
    const action = actionById.get(actionId);
    if (action && !action.pinned && !visibleActionIds.has(action.id)) {
      recentActions.push(action);
    }
  });
  const recentActionIdSet = new Set(recentActions.map((action) => action.id));
  const customOverflowActions = overflowActions.filter(
    (action) => action.group === "custom" && !recentActionIdSet.has(action.id),
  );
  const templateOverflowActions = overflowActions.filter(
    (action) => action.group !== "custom" && !recentActionIdSet.has(action.id),
  );
  const hasMenuActions =
    recentActions.length > 0 ||
    customOverflowActions.length > 0 ||
    templateOverflowActions.length > 0;

  useEffect(() => {
    if (!recentKey) {
      setRecentActionIds([]);
      return undefined;
    }

    let cancelled = false;
    setRecentActionIds(templatePickerRecentMemory.get(recentKey) ?? []);
    void invoke<string | null>("get_setting", {
      key: templatePickerRecentSettingKey(recentKey),
    })
      .then((value) => {
        if (cancelled) {
          return;
        }
        const recentIds = parseTemplatePickerRecentSetting(value);
        templatePickerRecentMemory.set(recentKey, recentIds);
        setRecentActionIds(recentIds);
      })
      .catch(() => {
        // Browser preview or a transient backend failure should not block template selection.
      });

    return () => {
      cancelled = true;
    };
  }, [recentKey]);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (target && pickerRef.current?.contains(target)) {
        return;
      }
      setMenuOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen) {
      focusFirstEnabledMenuButton(menuRef.current);
    }
  }, [menuOpen]);

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLSpanElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusNextMenuButton(menuRef.current, 1);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      focusNextMenuButton(menuRef.current, -1);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setMenuOpen(false);
      window.setTimeout(() => menuButtonRef.current?.focus(), 0);
    }
  }

  function rememberAction(action: TemplatePickerAction) {
    if (!recentKey || action.pinned) {
      return;
    }
    if (action.remember === false) {
      return;
    }

    setRecentActionIds((current) => {
      const next = [action.id, ...current.filter((actionId) => actionId !== action.id)].slice(
        0,
        TEMPLATE_PICKER_RECENT_LIMIT,
      );
      templatePickerRecentMemory.set(recentKey, next);
      void invoke("set_setting", {
        key: templatePickerRecentSettingKey(recentKey),
        value: serializeTemplatePickerRecentSetting(next),
      }).catch(() => undefined);
      return next;
    });
  }

  function renderActionButton(action: TemplatePickerAction, role?: "menuitem") {
    return (
      <button
        type="button"
        key={action.id}
        className={action.className}
        disabled={action.disabled}
        role={role}
        title={action.title}
        onClick={() => {
          setMenuOpen(false);
          rememberAction(action);
          void action.onClick();
        }}
      >
        {action.label}
      </button>
    );
  }

  return (
    <div
      className={compact ? "templatePicker compact" : "templatePicker"}
      aria-label={ariaLabel}
      ref={pickerRef}
    >
      <span>{label}</span>
      {visibleActions.map((action) => renderActionButton(action))}
      {hasMenuActions ? (
        <span className="templatePickerMoreActions">
          <button
            type="button"
            ref={menuButtonRef}
            className="secondaryButton"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((shown) => !shown)}
            title={`${label}更多选项`}
          >
            更多
          </button>
          {menuOpen ? (
            <span
              className="templatePickerMenu"
              role="menu"
              ref={menuRef}
              onKeyDown={handleMenuKeyDown}
            >
              {recentActions.length > 0 ? (
                <span className="templatePickerMenuGroup">
                  <span className="templatePickerMenuLabel" role="presentation">
                    最近使用
                  </span>
                  {recentActions.map((action) => renderActionButton(action, "menuitem"))}
                </span>
              ) : null}
              {customOverflowActions.length > 0 ? (
                <span className="templatePickerMenuGroup">
                  <span className="templatePickerMenuLabel" role="presentation">
                    自定义
                  </span>
                  {customOverflowActions.map((action) => renderActionButton(action, "menuitem"))}
                </span>
              ) : null}
              {templateOverflowActions.length > 0 ? (
                <span className="templatePickerMenuGroup">
                  <span className="templatePickerMenuLabel" role="presentation">
                    更多模板
                  </span>
                  {templateOverflowActions.map((action) => renderActionButton(action, "menuitem"))}
                </span>
              ) : null}
            </span>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}
