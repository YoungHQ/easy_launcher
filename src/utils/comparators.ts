import type { AiSelectionAction, AiAssistant, AiProvider } from "../types";

export function compareSelectionActionRows(left: AiSelectionAction, right: AiSelectionAction): number {
  return (
    left.sortOrder - right.sortOrder ||
    left.selectionLabel.localeCompare(right.selectionLabel, "zh-Hans") ||
    left.assistantName.localeCompare(right.assistantName, "zh-Hans") ||
    left.assistantId.localeCompare(right.assistantId)
  );
}

export function compareAiAssistantsForSettings(left: AiAssistant, right: AiAssistant): number {
  return (
    left.sortOrder - right.sortOrder ||
    left.name.localeCompare(right.name, "zh-Hans") ||
    left.id.localeCompare(right.id)
  );
}

export function compareAiProvidersForSettings(left: AiProvider, right: AiProvider): number {
  return (
    left.sortOrder - right.sortOrder ||
    left.name.localeCompare(right.name, "zh-Hans") ||
    left.id.localeCompare(right.id)
  );
}

export function reindexSelectionActionRows(rows: AiSelectionAction[]): AiSelectionAction[] {
  return rows.map((row, index) => ({ ...row, sortOrder: index }));
}

export function reindexAiAssistants(rows: AiAssistant[]): AiAssistant[] {
  return rows.map((row, index) => ({ ...row, sortOrder: index }));
}

export function reindexAiProviders(rows: AiProvider[]): AiProvider[] {
  return rows.map((row, index) => ({ ...row, sortOrder: index }));
}
