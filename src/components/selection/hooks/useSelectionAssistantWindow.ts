import { useEffect } from "react";
import type {
  MouseEvent as ReactMouseEvent,
  MutableRefObject,
  RefObject,
} from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { SelectionViewMode } from "../../../types";
import {
  focusFirstEnabledMenuButton,
} from "../../../utils/aiTemplateUtils";
import { isInteractiveDragTarget } from "../../../utils/windowDragUtils";
import { resizeSelectionWindow } from "../../../utils/selectionWindowUtils";

type UseSelectionAssistantWindowOptions = {
  viewMode: SelectionViewMode;
  actionCount: number;
  showMoreActions: boolean;
  overflowActionCount: number;
  moreActionsRef: RefObject<HTMLDivElement | null>;
  moreActionsMenuRef: RefObject<HTMLDivElement | null>;
  showMoreActionsRef: MutableRefObject<boolean>;
  setShowMoreActions: (shown: boolean) => void;
};

export function useSelectionAssistantWindow({
  viewMode,
  actionCount,
  showMoreActions,
  overflowActionCount,
  moreActionsRef,
  moreActionsMenuRef,
  showMoreActionsRef,
  setShowMoreActions,
}: UseSelectionAssistantWindowOptions) {
  useEffect(() => {
    resizeSelectionWindow(viewMode, {
      showMoreActions,
      overflowActionCount,
    });
  }, [viewMode, actionCount, showMoreActions, overflowActionCount]);

  useEffect(() => {
    showMoreActionsRef.current = showMoreActions;
  }, [showMoreActions, showMoreActionsRef]);

  useEffect(() => {
    if (!showMoreActions) {
      return undefined;
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (target && moreActionsRef.current?.contains(target)) {
        return;
      }
      setShowMoreActions(false);
    }

    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [moreActionsRef, setShowMoreActions, showMoreActions]);

  useEffect(() => {
    if (showMoreActions) {
      focusFirstEnabledMenuButton(moreActionsMenuRef.current);
    }
  }, [moreActionsMenuRef, showMoreActions]);

  function startWindowDrag(event: ReactMouseEvent<HTMLElement>) {
    if (event.button !== 0) {
      return;
    }

    if (isInteractiveDragTarget(event.target)) {
      return;
    }

    getCurrentWindow()
      .startDragging()
      .catch(() => {
        // Browser preview has no desktop window to drag.
      });
  }

  function startWindowResize(event: ReactMouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    getCurrentWindow()
      .startResizeDragging("SouthEast")
      .catch(() => {
        // Browser preview has no desktop window to resize.
      });
  }

  return {
    startWindowDrag,
    startWindowResize,
  };
}
