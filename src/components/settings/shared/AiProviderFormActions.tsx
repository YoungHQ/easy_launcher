import { useState, useEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { focusFirstEnabledMenuButton, focusNextMenuButton } from "../../../utils/aiTemplateUtils";

export function AiProviderFormActions({
  isTesting,
  onSave,
  onSaveAndTest,
}: {
  isTesting: boolean;
  onSave: () => unknown;
  onSaveAndTest: () => unknown;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const actionsRef = useRef<HTMLSpanElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (target && actionsRef.current?.contains(target)) {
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

  return (
    <span className="aiProviderActions" ref={actionsRef}>
      <button type="button" onClick={() => void onSaveAndTest()} disabled={isTesting}>
        {isTesting ? "测试中" : "保存并测试"}
      </button>
      <span className="aiProviderMoreActions">
        <button
          type="button"
          ref={menuButtonRef}
          className="secondaryButton"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((shown) => !shown)}
          title="更多供应商保存选项"
        >
          更多
        </button>
        {menuOpen ? (
          <span
            className="aiProviderActionMenu"
            role="menu"
            ref={menuRef}
            onKeyDown={handleMenuKeyDown}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                void onSave();
              }}
            >
              仅保存
            </button>
          </span>
        ) : null}
      </span>
    </span>
  );
}
