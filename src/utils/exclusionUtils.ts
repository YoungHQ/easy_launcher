import type { ExclusionMatchType, StoredExclusionMatchType } from "../types";

export function normalizeExclusionMatchType(
  matchType: StoredExclusionMatchType,
  pattern: string,
): ExclusionMatchType {
  if (matchType === "result_id") {
    return "id";
  }
  if (matchType === "path_pattern") {
    return pattern.includes("*") || pattern.includes("?") ? "glob" : "prefix";
  }
  return matchType;
}

export function exclusionMatchTypeLabel(matchType: ExclusionMatchType): string {
  switch (matchType) {
    case "id":
      return "结果 ID";
    case "prefix":
      return "路径前缀";
    case "glob":
      return "Glob";
    default:
      return "隐藏规则";
  }
}
