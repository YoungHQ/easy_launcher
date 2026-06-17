import type {
  Dispatch,
  KeyboardEvent as ReactKeyboardEvent,
  SetStateAction,
} from "react";
import type {
  ResultContextAction,
  ResultContextSession,
  SlashBoardScope,
} from "../types/common";
import type { SearchResult } from "../types/search";
import type { TodoDraft } from "../types/todo";
import { nextSlashBoardScope } from "./slashBoardUtils";
import { navMoveFromKey, stepSelectionIndex } from "./navigationUtils";

type SearchNavigationEvent = ReactKeyboardEvent<HTMLInputElement | HTMLDivElement>;

type SelectionIndexSetter = Dispatch<SetStateAction<number>>;
type ScopeSetter = Dispatch<SetStateAction<SlashBoardScope>>;

export function handleSlashBoardNavigation(
  event: SearchNavigationEvent,
  options: {
    active: boolean;
    visibleScopes: { id: SlashBoardScope }[];
    resultCount: number;
    selectedResult: SearchResult | undefined;
    setScope: ScopeSetter;
    setSelectedIndex: SelectionIndexSetter;
    clearQuery: () => void;
    openResultContextMenu: (result: SearchResult) => void;
    executeSelectedResult: (result: SearchResult) => void | Promise<void>;
  },
): boolean {
  if (!options.active) {
    return false;
  }

  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    options.setScope((current) =>
      nextSlashBoardScope(
        current,
        event.key === "ArrowRight" ? 1 : -1,
        options.visibleScopes,
      ),
    );
    options.setSelectedIndex(0);
    return true;
  }

  const slashMove = navMoveFromKey(event.key);
  if (slashMove) {
    event.preventDefault();
    options.setSelectedIndex((current) =>
      stepSelectionIndex(current, options.resultCount, slashMove),
    );
    return true;
  }

  if (event.key === "Enter" && options.selectedResult) {
    event.preventDefault();
    if (event.shiftKey) {
      options.openResultContextMenu(options.selectedResult);
      return true;
    }
    void options.executeSelectedResult(options.selectedResult);
    return true;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    options.clearQuery();
    return true;
  }

  return false;
}

export function handleContextNavigation(
  event: SearchNavigationEvent,
  options: {
    session: ResultContextSession | null;
    actions: ResultContextAction[];
    selectedIndex: number;
    setSelectedIndex: SelectionIndexSetter;
    closeContext: () => void;
    executeContextAction: (action: ResultContextAction) => void | Promise<void>;
  },
): boolean {
  if (!options.session) {
    return false;
  }

  const contextMove = navMoveFromKey(event.key);
  if (contextMove) {
    event.preventDefault();
    options.setSelectedIndex((current) =>
      stepSelectionIndex(current, options.actions.length, contextMove),
    );
    return true;
  }

  if (event.key === "Enter") {
    event.preventDefault();
    const action =
      options.actions[Math.min(options.selectedIndex, options.actions.length - 1)];
    if (action) {
      void options.executeContextAction(action);
    }
    return true;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    options.closeContext();
    return true;
  }

  return false;
}

export function handleTodoDraftNavigation(
  event: SearchNavigationEvent,
  options: {
    draft: TodoDraft | null;
    saveDraft: () => void | Promise<void>;
    cancelDraft: () => void;
  },
): boolean {
  if (!options.draft) {
    return false;
  }

  if (event.key === "Enter") {
    event.preventDefault();
    void options.saveDraft();
    return true;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    options.cancelDraft();
    return true;
  }

  return false;
}

export function handleResultNavigation(
  event: SearchNavigationEvent,
  options: {
    query: string;
    resultCount: number;
    selectedResult: SearchResult | undefined;
    setSelectedIndex: SelectionIndexSetter;
    openTodoDraftFromQuery: (query: string) => boolean;
    clearQuery: () => void;
    hideLauncherWindow: () => void | Promise<void>;
    openResultContextMenu: (result: SearchResult) => void;
    executeSelectedResult: (result: SearchResult) => void | Promise<void>;
  },
): boolean {
  const move = navMoveFromKey(event.key);
  if (move) {
    event.preventDefault();
    options.setSelectedIndex((current) =>
      stepSelectionIndex(current, options.resultCount, move),
    );
    return true;
  }

  if (event.key === "Enter" && options.openTodoDraftFromQuery(options.query)) {
    event.preventDefault();
    return true;
  }

  if (event.key === "Enter" && options.selectedResult) {
    event.preventDefault();
    if (event.shiftKey) {
      options.openResultContextMenu(options.selectedResult);
      return true;
    }
    void options.executeSelectedResult(options.selectedResult);
    return true;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    if (options.query.trim().length === 0) {
      void options.hideLauncherWindow();
      return true;
    }
    options.clearQuery();
    return true;
  }

  return false;
}
