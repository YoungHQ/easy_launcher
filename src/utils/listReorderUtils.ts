import type { NavMove } from "../types/common";

/**
 * Calculate target index for moving an item in a list
 */
export function calculateMoveTargetIndex(
  sourceIndex: number,
  listLength: number,
  move: NavMove,
): number {
  const lastIndex = listLength - 1;

  switch (move) {
    case "home":
      return 0;
    case "end":
      return lastIndex;
    case "up":
      return Math.max(0, sourceIndex - 1);
    case "down":
      return Math.min(lastIndex, sourceIndex + 1);
    default:
      return sourceIndex;
  }
}

/**
 * Reorder items in a list by moving source to target position
 */
export function reorderListItems<T>(
  items: T[],
  sourceIndex: number,
  targetIndex: number,
): T[] {
  if (sourceIndex === targetIndex || sourceIndex < 0 || targetIndex < 0) {
    return items;
  }

  const nextItems = [...items];
  const [sourceItem] = nextItems.splice(sourceIndex, 1);
  nextItems.splice(targetIndex, 0, sourceItem);
  return nextItems;
}

/**
 * Move item in list by NavMove direction
 */
export function moveListItem<T>(
  items: T[],
  sourceIndex: number,
  move: NavMove,
): T[] {
  if (sourceIndex < 0) {
    return items;
  }

  const targetIndex = calculateMoveTargetIndex(sourceIndex, items.length, move);
  return reorderListItems(items, sourceIndex, targetIndex);
}
