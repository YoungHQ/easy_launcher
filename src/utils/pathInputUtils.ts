import type { PathInputAccept, PathInputCarryIn, DroppedPathCandidate, CarryInSnapshot, ResultKind } from "../types";
import { isExecutablePath, isUrlLike } from "./validators";
import { carryInSnapshotStatus } from "./resultUtils";

function isResultKind(value: unknown): value is ResultKind {
  return typeof value === "string" && ["app", "file", "command", "webSearch", "phrase", "calculator", "aiPrompt", "mark", "todo"].includes(value);
}

export function pathInputAcceptLabel(accept: PathInputAccept): string {
  switch (accept) {
    case "program":
      return "程序";
    case "json":
      return "JSON";
    case "url":
      return "URL";
    case "path":
      return "路径";
    case "any":
    default:
      return "内容";
  }
}

export function pathInputAcceptsValue(
  value: string,
  accepts: PathInputAccept[],
  kind?: ResultKind,
): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  if (accepts.includes("any")) {
    return true;
  }

  return accepts.some((accept) => {
    switch (accept) {
      case "program":
        return kind === "app" || isExecutablePath(trimmed);
      case "json":
        return trimmed.toLowerCase().endsWith(".json");
      case "url":
        return isUrlLike(trimmed);
      case "path":
        return !isUrlLike(trimmed);
      default:
        return false;
    }
  });
}

export function shouldValidatePathInputValue(value: string, accepts: PathInputAccept[]): boolean {
  const trimmed = value.trim();
  if (!trimmed || isUrlLike(trimmed) || accepts.includes("any")) {
    return false;
  }

  return accepts.some((accept) => accept === "path" || accept === "program" || accept === "json");
}

export function droppedPathCandidate(dataTransfer: DataTransfer): DroppedPathCandidate | null {
  const appPayload = dataTransfer.getData("application/x-easy-launcher-result");
  if (appPayload) {
    try {
      const parsed = JSON.parse(appPayload) as Partial<DroppedPathCandidate>;
      if (typeof parsed.value === "string" && parsed.value.trim()) {
        return {
          value: parsed.value.trim(),
          title: typeof parsed.title === "string" ? parsed.title : undefined,
          kind: isResultKind(parsed.kind) ? parsed.kind : undefined,
        };
      }
    } catch {
      // Fall through to plain text / URI parsing.
    }
  }

  const uriList = dataTransfer.getData("text/uri-list");
  const uriPath = uriList
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith("#"));
  if (uriPath) {
    return { value: localPathFromDroppedText(uriPath) };
  }

  const plainText = dataTransfer.getData("text/plain").trim();
  if (plainText) {
    return { value: localPathFromDroppedText(plainText) };
  }

  const file = dataTransfer.files[0];
  if (!file) {
    return null;
  }

  const fileWithPath = file as File & { path?: string };
  return {
    value: fileWithPath.path || file.name,
    title: file.name,
  };
}

export function localPathFromDroppedText(value: string): string {
  const trimmed = value.trim();
  if (!trimmed.toLowerCase().startsWith("file://")) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const pathname = decodeURIComponent(url.pathname);
    const withoutLeadingSlash = pathname.match(/^\/[a-zA-Z]:\//)
      ? pathname.slice(1)
      : pathname;
    return withoutLeadingSlash.replace(/\//g, "\\");
  } catch {
    return trimmed.replace(/^file:\/+/i, "");
  }
}

export function carryInForPathInput(
  snapshot: CarryInSnapshot | null,
  accepts: PathInputAccept[],
): PathInputCarryIn {
  const status = carryInSnapshotStatus(snapshot);
  if (!snapshot || !status.valid) {
    return {
      value: null,
      label: "无可用对象",
      detail: status.detail,
      disabledReason: status.detail,
    };
  }

  const value = snapshot.result.subtitle.trim();
  if (!pathInputAcceptsValue(value, accepts, snapshot.result.kind)) {
    return {
      value: null,
      label: snapshot.result.title,
      detail: status.detail,
      disabledReason: `当前选中项不是${accepts.map(pathInputAcceptLabel).join(" / ")}`,
    };
  }

  return {
    value,
    label: snapshot.result.title,
    detail: `${snapshot.result.title} · ${value}`,
  };
}
