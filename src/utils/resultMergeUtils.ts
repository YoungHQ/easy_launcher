import type { SearchResult, SearchIconUpdate, AiMessage } from "../types";
import { cacheResultIcons, cachedIconPathForResult } from "./iconUtils";

export function fallbackResults(query: string): SearchResult[] {
  const allResults: SearchResult[] = [
    {
      id: "fallback-app-vscode",
      title: "Visual Studio Code",
      subtitle: "前端 mock 应用结果",
      kind: "app",
      action: "launchApp",
      source: "应用",
      score: 0.98,
      shortcut: "Enter",
    },
    {
      id: "fallback-file-plan",
      title: "product-plan.md",
      subtitle: "docs/archive/f1-flow/product-plan-f1-flow.md",
      kind: "file",
      action: "openFile",
      source: "文件",
      score: 0.86,
      shortcut: "Enter",
    },
    {
      id: "fallback-command-settings",
      title: "打开系统设置",
      subtitle: "ms-settings:",
      kind: "command",
      action: "runCommand",
      source: "系统命令",
      score: 0.8,
      shortcut: "Enter",
    },
  ];

  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return [];
  }

  return allResults.filter(
    (result) =>
      result.title.toLowerCase().includes(normalizedQuery) ||
      result.subtitle.toLowerCase().includes(normalizedQuery),
  );
}

export function mergeIconUpdates(results: SearchResult[], updates: SearchIconUpdate[]): SearchResult[] {
  if (updates.length === 0) {
    return results;
  }

  const iconPaths = new Map(updates.map((update) => [update.resultId, update.iconPath]));
  let changed = false;
  const nextResults = results.map((result) => {
    const iconPath = iconPaths.get(result.id);
    if (!iconPath || result.iconPath === iconPath) {
      return result;
    }
    changed = true;
    return { ...result, iconPath };
  });

  return changed ? nextResults : results;
}

export function mergeResultsPreservingIcons(
  nextResults: SearchResult[],
  currentResults: SearchResult[],
  cachedIconPaths?: Map<string, string>,
): SearchResult[] {
  if (nextResults.length === 0) {
    return nextResults;
  }

  const currentIconPaths = new Map<string, string>();
  if (cachedIconPaths) {
    for (const [key, iconPath] of cachedIconPaths) {
      currentIconPaths.set(key, iconPath);
    }
  }
  cacheResultIcons(currentResults, currentIconPaths);

  if (currentIconPaths.size === 0) {
    return nextResults;
  }

  let changed = false;
  const mergedResults = nextResults.map((result) => {
    if (result.iconPath) {
      return result;
    }

    const iconPath = cachedIconPathForResult(result, currentIconPaths);
    if (!iconPath) {
      return result;
    }

    changed = true;
    return { ...result, iconPath };
  });

  return changed ? mergedResults : nextResults;
}

export function mergeAiMessages(messages: AiMessage[]): AiMessage[] {
  const merged = new Map<string, AiMessage>();
  for (const message of messages) {
    merged.set(message.id, message);
  }
  return Array.from(merged.values());
}

const SELECTION_MARK_LIMIT_MIN = 100;
const SELECTION_MARK_LIMIT_MAX = 5000;
const SELECTION_MARK_LIMIT_DEFAULT = 500;

export function normalizeSelectionMarkLimit(value: string | null): number {
  const parsed = value === null ? Number.NaN : Number(value.trim());
  if (
    Number.isInteger(parsed) &&
    parsed >= SELECTION_MARK_LIMIT_MIN &&
    parsed <= SELECTION_MARK_LIMIT_MAX
  ) {
    return Math.trunc(parsed);
  }
  return SELECTION_MARK_LIMIT_DEFAULT;
}
