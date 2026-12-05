import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import {
  LAUNCHER_WINDOW_WIDTH,
  SETTINGS_WINDOW_WIDTH,
} from "../constants/appConstants";
import {
  AI_WINDOW_HEIGHT,
  AI_WINDOW_WIDTH,
  SEARCH_WINDOW_BOTTOM_GUTTER,
  SEARCH_WINDOW_MAX_HEIGHT,
  SEARCH_WINDOW_MIN_HEIGHT,
  SETTINGS_WINDOW_HEIGHT,
  SLASH_BOARD_WINDOW_MAX_HEIGHT,
} from "../constants/ui";
import type { AppError, SlashBoardScope, ViewMode } from "../types";

type UseMainWindowAutoResizeOptions = {
  launcherRef: RefObject<HTMLElement | null>;
  launcherOpenRevision: number;
  appError: AppError | null;
  contentLayoutKey?: string;
  resultCount: number;
  query: string;
  showSettings: boolean;
  slashBoardActive: boolean;
  slashBoardResultCount: number;
  slashBoardScope: SlashBoardScope;
  visibleSlashBoardScopeCount: number;
  viewMode: ViewMode;
};

export function useMainWindowAutoResize({
  launcherRef,
  launcherOpenRevision,
  appError,
  contentLayoutKey = "",
  resultCount,
  query,
  showSettings,
  slashBoardActive,
  slashBoardResultCount,
  slashBoardScope,
  visibleSlashBoardScopeCount,
  viewMode,
}: UseMainWindowAutoResizeOptions) {
  const windowSizeRef = useRef<{ width: number; height: number } | null>(null);
  const heightTweenRef = useRef<number | null>(null);
  const launcherOpenRevisionRef = useRef(launcherOpenRevision);

  useEffect(() => {
    if (!launcherRef.current) {
      return;
    }

    const openedSinceLastResize = launcherOpenRevisionRef.current !== launcherOpenRevision;
    launcherOpenRevisionRef.current = launcherOpenRevision;

    const measuredWindowSize = () => {
      const contentHeight =
        Math.ceil(launcherRef.current?.getBoundingClientRect().height ?? 0) +
        (showSettings || viewMode === "ai" ? 0 : SEARCH_WINDOW_BOTTOM_GUTTER);
      const width =
        showSettings
          ? SETTINGS_WINDOW_WIDTH
          : viewMode === "ai"
            ? AI_WINDOW_WIDTH
            : LAUNCHER_WINDOW_WIDTH;
      const height = showSettings
        ? SETTINGS_WINDOW_HEIGHT
        : viewMode === "ai"
          ? AI_WINDOW_HEIGHT
          : Math.max(
              SEARCH_WINDOW_MIN_HEIGHT,
              Math.min(
                contentHeight,
                slashBoardActive ? SLASH_BOARD_WINDOW_MAX_HEIGHT : SEARCH_WINDOW_MAX_HEIGHT,
              ),
            );

      return { width, height };
    };

    const { width, height } = measuredWindowSize();

    const appWindow = getCurrentWindow();
    const shouldTween = !showSettings && viewMode !== "ai";

    const applySize = (nextWidth: number, nextHeight: number) => {
      windowSizeRef.current = { width: nextWidth, height: nextHeight };
      appWindow.setSize(new LogicalSize(nextWidth, nextHeight)).catch(() => {
        // Browser preview has no desktop window to resize.
      });
    };

    if (heightTweenRef.current !== null) {
      cancelAnimationFrame(heightTweenRef.current);
      heightTweenRef.current = null;
    }

    const previous = windowSizeRef.current;
    if (openedSinceLastResize || !shouldTween || !previous || previous.width !== width) {
      applySize(width, height);
      if (openedSinceLastResize) {
        heightTweenRef.current = requestAnimationFrame(() => {
          heightTweenRef.current = null;
          const next = measuredWindowSize();
          applySize(next.width, next.height);
        });
      }
      return;
    }

    const startHeight = previous.height;
    if (startHeight === height) {
      return;
    }

    const distance = height - startHeight;
    const duration = Math.min(180, 80 + Math.abs(distance) * 0.6);
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(startHeight + distance * eased);
      applySize(width, current);
      if (t < 1) {
        heightTweenRef.current = requestAnimationFrame(step);
      } else {
        heightTweenRef.current = null;
      }
    };

    heightTweenRef.current = requestAnimationFrame(step);

    return () => {
      if (heightTweenRef.current !== null) {
        cancelAnimationFrame(heightTweenRef.current);
        heightTweenRef.current = null;
      }
    };
  }, [
    appError,
    contentLayoutKey,
    launcherRef,
    launcherOpenRevision,
    query,
    resultCount,
    showSettings,
    slashBoardActive,
    slashBoardResultCount,
    slashBoardScope,
    viewMode,
    visibleSlashBoardScopeCount,
  ]);
}
