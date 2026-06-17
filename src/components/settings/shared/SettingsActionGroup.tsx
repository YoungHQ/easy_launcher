import { useState, useEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { SettingsAction } from "../../../types/common";
import { focusFirstEnabledMenuButton, focusNextMenuButton } from "../../../utils/aiTemplateUtils";

type SettingsActionGroupProps = {
  ariaLabel: string;
  actions: SettingsAction[];
  menuLabel?: string;
  menuButtonClassName?: string;
  visibleCount?: number;
};

export function SettingsActionGroup({
  ariaLabel,
  actions,
  menuLabel = "更多",
  menuButtonClassName = "secondaryButton",
  visibleCount = 1,
}: SettingsActionGroupProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const groupRef = useRef<HTMLSpanElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLSpanElement | null>(null);
  const visibleActions = actions.slice(0, visibleCount);
  const overflowActions = actions.slice(visibleCount);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (target && groupRef.current?.contains(target)) {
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

  function renderActionButton(action: SettingsAction, role?: "menuitem") {
    return (
      <button
        type="button"
        key={action.id}
        className={action.className}
        data-settings-focus={action.focusId}
        disabled={action.disabled}
        role={role}
        title={action.title}
        onClick={() => {
          setMenuOpen(false);
          void action.onClick();
        }}
      >
        {action.label}
      </button>
    );
  }

  return (
    <span className="settingsActionGroup" aria-label={ariaLabel} ref={groupRef}>
      {visibleActions.map((action) => renderActionButton(action))}
      {overflowActions.length > 0 ? (
        <span className="settingsActionMore">
          <button
            type="button"
            ref={menuButtonRef}
            className={menuButtonClassName}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((shown) => !shown)}
            title={`${ariaLabel}更多选项`}
          >
            {menuLabel}
          </button>
          {menuOpen ? (
            <span
              className="settingsActionMenu"
              role="menu"
              ref={menuRef}
              onKeyDown={handleMenuKeyDown}
            >
              {overflowActions.map((action) => renderActionButton(action, "menuitem"))}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
