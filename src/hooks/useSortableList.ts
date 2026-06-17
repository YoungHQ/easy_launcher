import { useEffect, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import type { NavMove } from "../types/common";
import { moveListItem, reorderListItems } from "../utils/listReorderUtils";
import { isSortModeToggleKey, navMoveFromKey } from "../utils/navigationUtils";

export type SortableKeyboardMove<TItem, TId extends string = string> = {
  id: TId;
  originalItems: TItem[];
};

type SaveItemsOptions = {
  undo?: boolean;
};

type UseSortableListConfig<TItem, TId extends string> = {
  items: TItem[];
  getId: (item: TItem) => TId;
  reindex?: (items: TItem[]) => TItem[];
  saveItems: (
    items: TItem[],
    message?: string,
    options?: SaveItemsOptions,
  ) => void | Promise<void>;
  onConfirm?: (
    message: string,
    previousItems: TItem[],
    nextItems: TItem[],
  ) => void;
  setActionMessage: (message: string) => void;
  messages: {
    saved: string;
    moving: string;
    cancelled: string;
  };
};

export function useSortableList<TItem, TId extends string = string>({
  items,
  getId,
  reindex = (nextItems) => nextItems,
  saveItems,
  onConfirm,
  setActionMessage,
  messages,
}: UseSortableListConfig<TItem, TId>) {
  const [draggedId, setDraggedId] = useState<TId | null>(null);
  const [keyboardMove, setKeyboardMove] =
    useState<SortableKeyboardMove<TItem, TId> | null>(null);

  useEffect(() => {
    if (!draggedId) {
      return;
    }

    const stopDragging = () => setDraggedId(null);
    window.addEventListener("pointerup", stopDragging);
    window.addEventListener("blur", stopDragging);

    return () => {
      window.removeEventListener("pointerup", stopDragging);
      window.removeEventListener("blur", stopDragging);
    };
  }, [draggedId]);

  function saveReorderedItems(nextItems: TItem[]) {
    void saveItems(reindex(nextItems));
  }

  function moveItem(itemId: TId, move: NavMove) {
    const sourceIndex = items.findIndex((item) => getId(item) === itemId);
    const nextItems = moveListItem(items, sourceIndex, move);
    if (nextItems !== items) {
      saveReorderedItems(nextItems);
    }
  }

  function reorderItem(sourceId: TId, targetId: TId) {
    if (sourceId === targetId) {
      return;
    }

    const sourceIndex = items.findIndex((item) => getId(item) === sourceId);
    const targetIndex = items.findIndex((item) => getId(item) === targetId);
    const nextItems = reorderListItems(items, sourceIndex, targetIndex);
    if (nextItems !== items) {
      saveReorderedItems(nextItems);
    }
  }

  function confirmKeyboardMove(activeMove: SortableKeyboardMove<TItem, TId>) {
    setKeyboardMove(null);
    if (onConfirm) {
      onConfirm(messages.saved, activeMove.originalItems, items);
      return;
    }
    setActionMessage(messages.saved);
  }

  function handlePointerDown(
    event: ReactPointerEvent<HTMLElement>,
    itemId: TId,
  ) {
    event.preventDefault();
    setKeyboardMove(null);
    setDraggedId(itemId);
  }

  function handlePointerEnter(targetId: TId) {
    if (!draggedId || draggedId === targetId) {
      return;
    }
    reorderItem(draggedId, targetId);
  }

  function handleSortKeyDown(
    event: ReactKeyboardEvent<HTMLElement>,
    itemId: TId,
  ) {
    const activeMove = keyboardMove;

    if (isSortModeToggleKey(event.key)) {
      event.preventDefault();
      if (activeMove?.id === itemId) {
        confirmKeyboardMove(activeMove);
        return;
      }

      setKeyboardMove({
        id: itemId,
        originalItems: items,
      });
      setActionMessage(messages.moving);
      return;
    }

    if (event.key === "Enter" && activeMove?.id === itemId) {
      event.preventDefault();
      confirmKeyboardMove(activeMove);
      return;
    }

    if (event.key === "Escape" && activeMove?.id === itemId) {
      event.preventDefault();
      setKeyboardMove(null);
      void saveItems(activeMove.originalItems, messages.cancelled, { undo: false });
      return;
    }

    const move = navMoveFromKey(event.key);
    if (move === "up" || move === "down" || move === "home" || move === "end") {
      event.preventDefault();
      moveItem(itemId, move);
    }
  }

  return {
    draggedId,
    setDraggedId,
    keyboardMove,
    moveItem,
    reorderItem,
    handlePointerDown,
    handlePointerEnter,
    handleSortKeyDown,
  };
}
