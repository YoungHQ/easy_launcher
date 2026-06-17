import type { SearchResult } from "../types";

export function isQuickEntryCategoryResult(result: SearchResult): boolean {
  return result.id.startsWith("quick-entry-category:");
}

export function isQuickEntryWebTemplateResult(result: SearchResult): boolean {
  return result.id.startsWith("quick-entry-web-template:");
}

export function isQuickEntryToolResult(result: SearchResult): boolean {
  return result.id.startsWith("tool-entry:") || result.id.startsWith("tool-hint:");
}

export function quickEntryCategoryQuery(result: SearchResult, alias: string): string | null {
  const category = result.id.replace(/^quick-entry-category:/, "").trim();
  if (!category) {
    return null;
  }

  const entryAlias = alias.trim() || "/";
  return `${entryAlias}${category} `;
}

export function webTemplateQueryFromResult(result: SearchResult, alias: string): string | null {
  const keyword = result.title.trim();
  if (!keyword) {
    return null;
  }

  const entryAlias = alias.trim() || "/";
  return `${entryAlias}web ${keyword} `;
}

export function quickEntryToolQueryFromResult(result: SearchResult, alias: string): string | null {
  const command = result.id.replace(/^tool-(entry|hint):/, "").trim();
  const entryAlias = alias.trim() || "/";
  return command ? `${entryAlias}tools ${command} ` : null;
}

export function resultActionLabel(result: SearchResult, actionLabels: Record<string, string>): string {
  if (result.id === "internal:settings") {
    return "打开";
  }

  if (
    isQuickEntryCategoryResult(result) ||
    isQuickEntryWebTemplateResult(result) ||
    isQuickEntryToolResult(result)
  ) {
    return "进入";
  }

  return actionLabels[result.action];
}
