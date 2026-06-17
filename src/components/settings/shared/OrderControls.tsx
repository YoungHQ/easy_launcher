import { useState, useEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { NavMove } from "../../../types/common";
import { focusFirstEnabledMenuButton, focusNextMenuButton } from "../../../utils/aiTemplateUtils";

export function OrderControls({
  label,
  isFirst,
  isLast,
  onMove,
}: {
  label: string;
  isFirst: boolean;
  isLast: boolean;
  onMove: (move: NavMove) => void | Promise<void>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const controlsRef = useRef<HTMLSpanElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (target && controlsRef.current?.contains(target)) {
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

  function moveAndClose(move: NavMove) {
    setMenuOpen(false);
    void onMove(move);
  }

  return (
    <span className="selectionActionOrderControls sortableOrderControls" ref={controlsRef}>
      <button
        type="button"
        aria-label={`${label} 上移`}
        title="上移"
        disabled={isFirst}
        onClick={() => moveAndClose("up")}
      >
        ↑
      </button>
      <button
        type="button"
        aria-label={`${label} 下移`}
        title="下移"
        disabled={isLast}
        onClick={() => moveAndClose("down")}
      >
        ↓
      </button>
      <span className="orderMoreActions">
        <button
          type="button"
          ref={menuButtonRef}
          aria-label={`${label} 更多排序操作`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="更多排序操作"
          onClick={() => setMenuOpen((shown) => !shown)}
        >
          ...
        </button>
        {menuOpen ? (
          <span
            className="orderMoreMenu"
            role="menu"
            ref={menuRef}
            onKeyDown={handleMenuKeyDown}
          >
            <button
              type="button"
              role="menuitem"
              disabled={isFirst}
              onClick={() => moveAndClose("home")}
            >
              置顶
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={isLast}
              onClick={() => moveAndClose("end")}
            >
              置底
            </button>
          </span>
        ) : null}
      </span>
    </span>
  );
}
