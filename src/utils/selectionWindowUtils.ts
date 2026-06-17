import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import {
  SELECTION_PICKER_WINDOW_HEIGHT,
  SELECTION_PICKER_WINDOW_WIDTH,
  SELECTION_RESULT_WINDOW_HEIGHT,
  SELECTION_RESULT_WINDOW_WIDTH,
  SELECTION_TODO_WINDOW_HEIGHT,
  SELECTION_TODO_WINDOW_WIDTH,
} from "../constants/ui";
import type { SelectionViewMode } from "../types";

export function resizeSelectionWindow(
  mode: SelectionViewMode,
  options: {
    showMoreActions: boolean;
    overflowActionCount: number;
  },
) {
  const windowHandle = getCurrentWindow();
  if (mode === "picker") {
    const pickerHeight =
      SELECTION_PICKER_WINDOW_HEIGHT +
      (options.showMoreActions ? Math.min(options.overflowActionCount, 6) * 30 + 8 : 0);
    windowHandle
      .setMinSize(null)
      .then(() =>
        windowHandle.setSize(
          new LogicalSize(SELECTION_PICKER_WINDOW_WIDTH, pickerHeight),
        ),
      )
      .catch(() => {
        // Browser preview has no desktop selection window to resize.
      });
    return;
  }

  if (mode === "todoTime") {
    windowHandle
      .setMinSize(new LogicalSize(SELECTION_TODO_WINDOW_WIDTH, SELECTION_TODO_WINDOW_HEIGHT))
      .then(() =>
        windowHandle.setSize(
          new LogicalSize(SELECTION_TODO_WINDOW_WIDTH, SELECTION_TODO_WINDOW_HEIGHT),
        ),
      )
      .catch(() => {
        // Browser preview has no desktop selection window to resize.
      });
    return;
  }

  windowHandle
    .setMinSize(new LogicalSize(SELECTION_RESULT_WINDOW_WIDTH, SELECTION_RESULT_WINDOW_HEIGHT))
    .then(() =>
      windowHandle.setSize(
        new LogicalSize(SELECTION_RESULT_WINDOW_WIDTH, SELECTION_RESULT_WINDOW_HEIGHT),
      ),
    )
    .catch(() => {
      // Browser preview has no desktop selection window to resize.
    });
}
