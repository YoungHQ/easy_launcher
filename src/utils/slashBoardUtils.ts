import type { SlashBoardScope, SlashBoardScopeSetting, SearchResult } from "../types";

const slashBoardScopeIds: SlashBoardScope[] = [
  "all",
  "run",
  "phrase",
  "mark",
  "web",
  "tools",
  "recent",
  "open",
  "system",
];

const defaultSlashBoardScopeSettings: SlashBoardScopeSetting[] = slashBoardScopeIds.map((id) => ({
  id,
  visible: true,
}));

export function parseSlashBoardScopeSettings(value: string | null): unknown {
  if (!value) {
    return defaultSlashBoardScopeSettings;
  }
  try {
    return JSON.parse(value);
  } catch {
    return defaultSlashBoardScopeSettings;
  }
}

export function normalizeSlashBoardScopeSettings(value: unknown): SlashBoardScopeSetting[] {
  if (!Array.isArray(value)) {
    return defaultSlashBoardScopeSettings;
  }

  const knownIds = new Set<SlashBoardScope>(slashBoardScopeIds);
  const seenIds = new Set<SlashBoardScope>();
  const normalized: SlashBoardScopeSetting[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const id = (item as { id?: unknown }).id;
    if (typeof id !== "string") {
      continue;
    }
    const normalizedId = id === "text" ? "phrase" : id;
    if (!knownIds.has(normalizedId as SlashBoardScope)) {
      continue;
    }
    const scopeId = normalizedId as SlashBoardScope;
    if (seenIds.has(scopeId)) {
      continue;
    }
    seenIds.add(scopeId);
    normalized.push({
      id: scopeId,
      visible: (item as { visible?: unknown }).visible !== false,
    });
  }

  for (const id of slashBoardScopeIds) {
    if (!seenIds.has(id)) {
      normalized.push({ id, visible: true });
    }
  }

  return normalized.some((setting) => setting.visible)
    ? normalized
    : defaultSlashBoardScopeSettings;
}

export function slashBoardScopesFromSettings<T extends { id: SlashBoardScope }>(
  settings: SlashBoardScopeSetting[],
  allScopes: T[],
): T[] {
  const scopesById = new Map(allScopes.map((scope) => [scope.id, scope]));
  return normalizeSlashBoardScopeSettings(settings)
    .filter((setting) => setting.visible)
    .map((setting) => scopesById.get(setting.id))
    .filter((scope): scope is T => Boolean(scope));
}

export function nextSlashBoardScope(
  current: SlashBoardScope,
  direction: 1 | -1,
  scopes: { id: SlashBoardScope }[],
): SlashBoardScope {
  if (scopes.length === 0) {
    return "all";
  }
  const currentIndex = scopes.findIndex((scope) => scope.id === current);
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;
  const nextIndex = (safeIndex + direction + scopes.length) % scopes.length;
  return scopes[nextIndex].id;
}

export function slashBoardPreviewQueries(scope: SlashBoardScope, alias: string): string[] {
  const entryAlias = alias.trim() || "/";
  const entryQuery = (category: string) => `${entryAlias}${category}`;

  switch (scope) {
    case "all":
      return [
        entryQuery("recent-apps"),
        entryQuery("recent-folders"),
        entryQuery("web"),
        entryQuery("tools"),
        entryQuery("cmd"),
        entryQuery("text"),
        entryQuery("mark"),
        entryQuery("todo"),
      ];
    case "run":
      return [entryQuery("cmd")];
    case "phrase":
      return [entryQuery("text")];
    case "mark":
      return [entryQuery("mark")];
    case "web":
      return [entryQuery("web")];
    case "tools":
      return [entryQuery("tools")];
    case "recent":
      return [entryQuery("recent-apps"), entryQuery("recent-folders")];
    case "open":
    case "system":
      return [];
  }
}

export function mergeSlashBoardResultGroups(groups: SearchResult[][], limit: number): SearchResult[] {
  const merged: SearchResult[] = [];
  const seenIds = new Set<string>();
  let index = 0;

  while (merged.length < limit) {
    let added = false;
    for (const group of groups) {
      const result = group[index];
      if (!result || seenIds.has(result.id)) {
        continue;
      }
      seenIds.add(result.id);
      merged.push(result);
      added = true;
      if (merged.length >= limit) {
        break;
      }
    }

    if (!added) {
      break;
    }
    index += 1;
  }

  return merged;
}

export function slashBoardScopePrefix(scope: SlashBoardScope, alias: string): string {
  const entryAlias = alias.trim() || "/";
  switch (scope) {
    case "all":
      return entryAlias;
    case "run":
      return `${entryAlias}cmd`;
    case "phrase":
      return `${entryAlias}text`;
    case "mark":
      return `${entryAlias}mark`;
    case "web":
      return `${entryAlias}web`;
    case "tools":
      return `${entryAlias}tools`;
    case "recent":
      return `${entryAlias}recent`;
    case "open":
      return `${entryAlias}open`;
    case "system":
      return `${entryAlias}system`;
  }
}

export function slashBoardStaticResults(scope: SlashBoardScope, settingsResult: SearchResult): SearchResult[] {
  if (scope !== "system") {
    return [];
  }

  return [settingsResult];
}
