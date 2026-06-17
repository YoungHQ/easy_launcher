import type { SearchResult, SettingsQuickTarget } from "../types";

// 这些常量应该从 App.tsx 中获取，这里先定义为空数组
// 实际使用时需要从外部传入
const settingsQuickTargets: SettingsQuickTarget[] = [];
const frequentSettingsTargetIds: string[] = [];

export function settingsTargetsForQuery(
  query: string,
  targets: SettingsQuickTarget[],
  frequentIds: string[],
): SettingsQuickTarget[] {
  const tokens = settingsQueryTokens(query);
  if (tokens.length === 0) {
    return frequentIds
      .map((id) => targets.find((target) => target.id === id))
      .filter((target): target is SettingsQuickTarget => Boolean(target));
  }

  return targets
    .filter((target) => {
      const haystack = settingsTargetSearchText(target);
      return tokens.every((token) => haystack.includes(token));
    })
    .slice(0, 6);
}

export function settingsTargetFromResult(
  result: SearchResult,
  targets: SettingsQuickTarget[],
): SettingsQuickTarget | null {
  const prefix = "internal:settings-target:";
  if (!result.id.startsWith(prefix)) {
    return null;
  }

  const id = result.id.slice(prefix.length);
  return targets.find((target) => target.id === id) ?? null;
}

export function settingsSearchResult(): SearchResult {
  return {
    id: "internal:settings",
    title: "设置",
    subtitle: "打开 Easy Launcher 设置",
    kind: "command",
    action: "runCommand",
    source: "系统",
    score: 1,
    shortcut: "Enter",
  };
}

export function settingsTargetResult(target: SettingsQuickTarget): SearchResult {
  return {
    id: `internal:settings-target:${target.id}`,
    title: target.label,
    subtitle: `打开设置 · ${target.meta}`,
    kind: "command",
    action: "runCommand",
    source: "设置",
    score: 1,
    shortcut: "Enter",
  };
}

export function isSettingsLauncherQuery(query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return false;
  }

  return (
    "option".startsWith(normalized) ||
    "options".startsWith(normalized) ||
    normalized.startsWith("option ") ||
    normalized.startsWith("options ") ||
    "设置".includes(normalized) ||
    "配置".includes(normalized) ||
    normalized.startsWith("设置 ") ||
    normalized.startsWith("配置 ")
  );
}

export function settingsLauncherQueryText(query: string): string {
  const trimmed = query.trim();
  const normalized = trimmed.toLowerCase();
  const prefixes = ["option", "options", "设置", "配置"];

  for (const prefix of prefixes) {
    if (normalized === prefix || prefix.startsWith(normalized)) {
      return "";
    }
    if (normalized.startsWith(`${prefix} `)) {
      return trimmed.slice(prefix.length).trim();
    }
  }

  return trimmed;
}

export function settingsQueryTokens(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

export function settingsTargetSearchText(target: SettingsQuickTarget): string {
  return [target.label, target.meta, target.section, target.aiTab ?? "", ...target.keywords]
    .join(" ")
    .toLowerCase();
}

export function settingsLauncherResults(
  query: string,
  targets: SettingsQuickTarget[],
  frequentIds: string[],
): SearchResult[] {
  if (!isSettingsLauncherQuery(query)) {
    return [];
  }

  const queryTargets = settingsTargetsForQuery(settingsLauncherQueryText(query), targets, frequentIds);
  if (queryTargets.length === 0) {
    return [settingsSearchResult()];
  }

  const results = queryTargets.map(settingsTargetResult);
  return settingsLauncherQueryText(query).trim()
    ? results
    : [settingsSearchResult(), ...results].slice(0, 6);
}
