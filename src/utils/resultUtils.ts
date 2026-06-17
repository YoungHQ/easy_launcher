import type { SearchResult, CarryInSnapshot, CustomCommandType, ResultKind } from "../types";
import { isUrlLike, isExecutablePath } from "./validators";

const CARRY_IN_SNAPSHOT_TTL_MS = 10 * 60 * 1000; // 10 minutes

export function matchesPathBackedResult(result: SearchResult): boolean {
  return result.kind === "app" || result.kind === "file";
}

export function matchesExcludableResult(result: SearchResult): boolean {
  return result.kind === "app" || result.kind === "file";
}

export function matchesRankableResult(result: SearchResult): boolean {
  return (
    !result.id.startsWith("internal:") &&
    !result.id.startsWith("mark:") &&
    !result.id.startsWith("todo:") &&
    ["app", "file", "command", "webSearch"].includes(result.kind)
  );
}

export function matchesCustomCommandSavableResult(result: SearchResult): boolean {
  return (
    !result.id.startsWith("internal:") &&
    !result.id.startsWith("mark:") &&
    !result.id.startsWith("todo:") &&
    ["app", "file", "command", "webSearch"].includes(result.kind) &&
    result.subtitle.trim().length > 0
  );
}

export function resultRankingInput(result: SearchResult) {
  return {
    resultId: result.id,
    kind: result.kind,
    title: result.title,
    target: result.subtitle,
  };
}

export function isCarryInCandidate(result: SearchResult): boolean {
  return (
    !result.id.startsWith("internal:") &&
    !result.id.startsWith("context:") &&
    ["app", "file", "command", "webSearch", "aiAction"].includes(result.kind)
  );
}

export function carryInSnapshotStatus(snapshot: CarryInSnapshot | null): {
  valid: boolean;
  label: string;
  detail: string;
  title: string;
} {
  if (!snapshot) {
    return {
      valid: false,
      label: "无可用对象",
      detail: "先在主面板选中一项再回来",
      title: "",
    };
  }

  if (Date.now() - snapshot.capturedAt > CARRY_IN_SNAPSHOT_TTL_MS) {
    return {
      valid: false,
      label: "已过期",
      detail: "选中项超过 10 分钟,回到主面板重新选择",
      title: snapshot.result.subtitle,
    };
  }

  const sourceLabel = snapshot.source === "slashBoard" ? "Slash Board" : "搜索结果";
  return {
    valid: true,
    label: snapshot.result.title,
    detail: `${sourceLabel} · ${snapshot.result.subtitle || snapshot.result.source}`,
    title: `${snapshot.result.title}\n${snapshot.result.subtitle}`,
  };
}

export function resultName(result: SearchResult): string {
  const pathName = result.subtitle.split(/[\\/]/).pop()?.trim();
  return pathName || result.title;
}

export function customCommandTypeFromResult(result: SearchResult): CustomCommandType {
  return customCommandTypeFromCandidate(result.subtitle, result.kind);
}

export function customCommandTypeFromCandidate(value: string, kind?: ResultKind): CustomCommandType {
  if (isUrlLike(value) || kind === "webSearch") {
    return "url";
  }
  if (kind === "app" || isExecutablePath(value)) {
    return "program";
  }
  return "file";
}
