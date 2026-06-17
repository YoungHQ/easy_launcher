import type { ActionNoticeAction } from "../types/common";

/**
 * Helper to create order saved notice with undo action
 *
 * Creates an action message with optional undo functionality when items are reordered.
 * The undo action is only included if the order actually changed.
 *
 * @param config Configuration for the notice
 * @param setters Functions to set the action message
 */
export function createOrderSavedNotice<T>(
  config: {
    successMessage: string;
    previousItems: T[];
    nextItems: T[];
    getId: (item: T) => string;
    undoActionId:
      | "restoreAiProviderOrder"
      | "restoreAiAssistantOrder"
      | "restoreSelectionActionOrder";
    undo?: boolean;
  },
  setters: {
    setActionMessage: (message: string) => void;
    setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  },
): void {
  const { successMessage, previousItems, nextItems, getId, undoActionId, undo = true } = config;
  const { setActionMessage, setActionMessageWithActions } = setters;

  const previousOrder = previousItems.map(getId);
  const expectedOrder = nextItems.map(getId);

  const orderChanged = !stringArrayEqual(previousOrder, expectedOrder);

  if (undo && orderChanged) {
    setActionMessageWithActions(successMessage, [
      {
        id: undoActionId,
        label: "撤销",
        previousOrder,
        expectedOrder,
      } as ActionNoticeAction,
    ]);
  } else {
    setActionMessage(successMessage);
  }
}

/**
 * Check if two string arrays are equal
 */
function stringArrayEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((value, index) => value === b[index]);
}
