import { convertFileSrc } from "@tauri-apps/api/core";
import type { SearchResult } from "../types";

export function cacheResultIcons(results: SearchResult[], iconPaths: Map<string, string>) {
  for (const result of results) {
    if (result.iconPath) {
      for (const key of resultIconCacheKeys(result)) {
        iconPaths.set(key, result.iconPath);
      }
    }
  }
}

export function cachedIconPathForResult(result: SearchResult, iconPaths: Map<string, string>) {
  for (const key of resultIconCacheKeys(result)) {
    const iconPath = iconPaths.get(key);
    if (!iconPath) {
      continue;
    }
    return iconPath;
  }

  return null;
}

export function resultIconCacheKeys(result: SearchResult): string[] {
  const keys = [`id:${result.id}`];
  const path = normalizeResultIconPath(result.fileMetadata?.fullPath ?? result.subtitle);
  if (path && (result.kind === "file" || result.kind === "app")) {
    keys.push(`path:${path}`);
  }

  return keys;
}

export function normalizeResultIconPath(path: string): string {
  let normalized = path.trim().replace(/\//g, "\\").toLowerCase();
  while (normalized.length > 3 && normalized.endsWith("\\")) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
}

export function fileSrcForIconPath(iconPath?: string | null): string | null {
  if (!iconPath) {
    return null;
  }

  const tauriWindow = window as Window & { __TAURI_INTERNALS__?: unknown };
  if (!tauriWindow.__TAURI_INTERNALS__) {
    return null;
  }

  try {
    return convertFileSrc(iconPath);
  } catch {
    return null;
  }
}

export function appendIconRetryParam(iconSrc: string | null, retry: number): string | undefined {
  if (!iconSrc) {
    return undefined;
  }
  if (retry <= 0) {
    return iconSrc;
  }

  const separator = iconSrc.includes("?") ? "&" : "?";
  return `${iconSrc}${separator}retry=${retry}`;
}
