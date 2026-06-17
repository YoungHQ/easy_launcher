import type { ResultContextAction, SearchResult } from "../types";
import { resultName } from "./resultUtils";

type ResultContextActionHandlers = {
  executeSelectedResult: (result: SearchResult) => void | Promise<void>;
  setResultPinned: (result: SearchResult, pinned: boolean) => void | Promise<void>;
  addResultAlias: (result: SearchResult) => void | Promise<void>;
  deleteResultAliases: (result: SearchResult) => void | Promise<void>;
  openResultParent: (result: SearchResult) => void | Promise<void>;
  revealResultPath: (result: SearchResult) => void | Promise<void>;
  copyResultValue: (
    result: SearchResult,
    value: string,
    label: string,
  ) => void | Promise<void>;
  copyFileResult: (result: SearchResult) => void | Promise<void>;
  showResultNativeContextMenu: (result: SearchResult) => void | Promise<void>;
  openResultWithConfiguredEditor: (result: SearchResult) => void | Promise<void>;
  setResultAsEverythingPath: (result: SearchResult) => void | Promise<void>;
  setResultAsEditorPath: (
    result: SearchResult,
    kind: "file" | "folder",
  ) => void | Promise<void>;
  saveResultAsCustomCommand: (result: SearchResult) => void | Promise<void>;
  saveTextAsPhrase: (text: string, titleSeed?: string) => void | Promise<void>;
  openResultWithDialog: (result: SearchResult) => void | Promise<void>;
  openTerminalAtResult: (result: SearchResult) => void | Promise<void>;
  setResultQuickAccess: (result: SearchResult, pinned: boolean) => void | Promise<void>;
  runResultAsAdmin: (result: SearchResult) => void | Promise<void>;
  runResultAsUser: (result: SearchResult) => void | Promise<void>;
  openShortcutTargetParent: (result: SearchResult) => void | Promise<void>;
  deleteResultPath: (result: SearchResult) => void | Promise<void>;
  hideResultFromSearch: (result: SearchResult) => void | Promise<void>;
  hidePathPrefixFromSearch: (result: SearchResult) => void | Promise<void>;
  completeTodoResult: (result: SearchResult) => void | Promise<void>;
  snoozeTodoResult: (result: SearchResult) => void | Promise<void>;
  editTodoReminderTime: (result: SearchResult) => void | Promise<void>;
  editTodoText: (result: SearchResult) => void | Promise<void>;
  deleteTodoResult: (result: SearchResult) => void | Promise<void>;
  editMarkResult: (result: SearchResult) => void | Promise<void>;
  deleteMarkResult: (result: SearchResult) => void | Promise<void>;
};

export async function dispatchResultContextAction(
  action: ResultContextAction,
  result: SearchResult,
  handlers: ResultContextActionHandlers,
) {
  switch (action.id) {
    case "execute":
      await handlers.executeSelectedResult(result);
      return;
    case "pinResult":
      await handlers.setResultPinned(result, true);
      return;
    case "unpinResult":
      await handlers.setResultPinned(result, false);
      return;
    case "addAlias":
      await handlers.addResultAlias(result);
      return;
    case "deleteAlias":
      await handlers.deleteResultAliases(result);
      return;
    case "openParent":
      await handlers.openResultParent(result);
      return;
    case "revealPath":
      await handlers.revealResultPath(result);
      return;
    case "copyPath":
      await handlers.copyResultValue(result, result.subtitle, "路径");
      return;
    case "copyName":
      await handlers.copyResultValue(result, resultName(result), "名称");
      return;
    case "copyFile":
      await handlers.copyFileResult(result);
      return;
    case "showNativeContextMenu":
      await handlers.showResultNativeContextMenu(result);
      return;
    case "openConfiguredEditor":
      await handlers.openResultWithConfiguredEditor(result);
      return;
    case "setEverythingPath":
      await handlers.setResultAsEverythingPath(result);
      return;
    case "setFileEditor":
      await handlers.setResultAsEditorPath(result, "file");
      return;
    case "setFolderEditor":
      await handlers.setResultAsEditorPath(result, "folder");
      return;
    case "saveCustomCommand":
      await handlers.saveResultAsCustomCommand(result);
      return;
    case "savePhrase":
      await handlers.saveTextAsPhrase(result.subtitle, result.title);
      return;
    case "openWith":
      await handlers.openResultWithDialog(result);
      return;
    case "openTerminal":
      await handlers.openTerminalAtResult(result);
      return;
    case "addQuickAccess":
      await handlers.setResultQuickAccess(result, true);
      return;
    case "removeQuickAccess":
      await handlers.setResultQuickAccess(result, false);
      return;
    case "runAsAdmin":
      await handlers.runResultAsAdmin(result);
      return;
    case "runAsUser":
      await handlers.runResultAsUser(result);
      return;
    case "openShortcutTargetParent":
      await handlers.openShortcutTargetParent(result);
      return;
    case "deletePath":
      await handlers.deleteResultPath(result);
      return;
    case "hideResult":
      await handlers.hideResultFromSearch(result);
      return;
    case "hidePathPrefix":
      await handlers.hidePathPrefixFromSearch(result);
      return;
    case "todoComplete":
      await handlers.completeTodoResult(result);
      return;
    case "todoSnooze":
      await handlers.snoozeTodoResult(result);
      return;
    case "todoEditTime":
      await handlers.editTodoReminderTime(result);
      return;
    case "todoEditText":
      await handlers.editTodoText(result);
      return;
    case "todoDelete":
      await handlers.deleteTodoResult(result);
      return;
    case "markEdit":
      await handlers.editMarkResult(result);
      return;
    case "markDelete":
      await handlers.deleteMarkResult(result);
      return;
    default:
      return;
  }
}
