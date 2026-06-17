import type { SearchResult } from "../types";
import { isUrlLike, isDirectoryResult } from "./validators";
import { escapeRegExp } from "./validators";

export function exclusionPrefixForResult(result: SearchResult): string {
  const path = result.subtitle.trim();
  if (!path || isUrlLike(path)) {
    return "";
  }
  if (isDirectoryResult(result)) {
    return path.replace(/[\\/]+$/g, "");
  }
  return parentPathFromLocalPath(path);
}

export function parentPathFromLocalPath(path: string): string {
  const trimmed = path.trim().replace(/[\\/]+$/g, "");
  const separatorIndex = Math.max(trimmed.lastIndexOf("\\"), trimmed.lastIndexOf("/"));
  if (separatorIndex <= 0) {
    return trimmed;
  }
  if (/^[a-zA-Z]:[\\/]?$/.test(trimmed.slice(0, separatorIndex + 1))) {
    return trimmed.slice(0, separatorIndex + 1);
  }
  return trimmed.slice(0, separatorIndex);
}

export function pathPatternWithWindowsWildcard(pattern: string): string {
  const normalized = pattern.trim().replace(/[\\/]+$/g, "");
  if (!normalized) {
    return pattern;
  }
  if (normalized.endsWith("\\*") || normalized.endsWith("/*")) {
    return normalized;
  }
  return `${escapeGlobLiteral(normalized)}\\*`;
}

export function escapeGlobLiteral(value: string): string {
  let escaped = "";
  for (let index = 0; index < value.length; index += 1) {
    const current = value[index];
    const maybeEscaped = value.slice(index, index + 3);
    if (maybeEscaped === "[*]" || maybeEscaped === "[?]") {
      escaped += maybeEscaped;
      index += 2;
      continue;
    }
    if (current === "*") {
      escaped += "[*]";
      continue;
    }
    if (current === "?") {
      escaped += "[?]";
      continue;
    }
    escaped += current;
  }
  return escaped;
}
