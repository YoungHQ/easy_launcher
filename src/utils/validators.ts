import type { ResultKind, SearchResult } from "../types";
import { BUILTIN_SELECTION_ASSISTANT_IDS } from "../constants/ai";

export function isResultKind(value: unknown): value is ResultKind {
  return (
    typeof value === "string" &&
    ["app", "file", "command", "calculator", "aiAction", "webSearch", "tool"].includes(value)
  );
}

export function isExecutablePath(value: string): boolean {
  return value.trim().toLowerCase().endsWith(".exe");
}

export function isUrlLike(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

export function isDirectoryResult(result: SearchResult): boolean {
  return result.fileMetadata?.isDir === true || result.source.includes("目录");
}

export function isSlashBoardAliasQuery(query: string, alias: string): boolean {
  const entryAlias = alias.trim();
  return Boolean(entryAlias) && query.trim() === entryAlias;
}

export function integerFromInput(value: string, fallback: number): number {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function isBuiltinSelectionAssistantId(id: string): boolean {
  return BUILTIN_SELECTION_ASSISTANT_IDS.has(id);
}
