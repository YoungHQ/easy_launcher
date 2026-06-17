import type { AiSelectionAction, AiAssistant, AiProvider } from "../types";
import {
  compareSelectionActionRows,
  compareAiAssistantsForSettings,
  compareAiProvidersForSettings,
} from "./comparators";

export function mergeSelectionActions(
  current: AiSelectionAction[],
  updatedRows: AiSelectionAction[],
): AiSelectionAction[] {
  if (updatedRows.length === 0) {
    return current;
  }

  const updatedByAssistantId = new Map(
    updatedRows.map((row) => [row.assistantId, row] as const),
  );
  const merged = current.map((row) => updatedByAssistantId.get(row.assistantId) ?? row);
  const currentIds = new Set(current.map((row) => row.assistantId));
  for (const row of updatedRows) {
    if (!currentIds.has(row.assistantId)) {
      merged.push(row);
    }
  }
  return merged.sort(compareSelectionActionRows);
}

export function mergeAiAssistants(current: AiAssistant[], updatedRows: AiAssistant[]): AiAssistant[] {
  if (updatedRows.length === 0) {
    return current;
  }

  const updatedById = new Map(updatedRows.map((row) => [row.id, row] as const));
  const merged = current.map((row) => updatedById.get(row.id) ?? row);
  const currentIds = new Set(current.map((row) => row.id));
  for (const row of updatedRows) {
    if (!currentIds.has(row.id)) {
      merged.push(row);
    }
  }
  return merged.sort(compareAiAssistantsForSettings);
}

export function mergeAiProviders(current: AiProvider[], updatedRows: AiProvider[]): AiProvider[] {
  if (updatedRows.length === 0) {
    return current;
  }

  const updatedById = new Map(updatedRows.map((row) => [row.id, row] as const));
  const merged = current.map((row) => updatedById.get(row.id) ?? row);
  const currentIds = new Set(current.map((row) => row.id));
  for (const row of updatedRows) {
    if (!currentIds.has(row.id)) {
      merged.push(row);
    }
  }
  return merged.sort(compareAiProvidersForSettings);
}
