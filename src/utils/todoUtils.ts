import type { TodoTimePreset, TodoNewDraft, TodoDraft } from "../types";
import { formatTodoReminderTime, localDateInputValue, localTimeInputValue } from "./dateTimeUtils";
import { escapeRegExp } from "./validators";

export function todoTimePresetOptions(): Array<{ id: TodoTimePreset; label: string; detail: string }> {
  return [
    todoPresetOption("10m", "10 分钟后"),
    todoPresetOption("30m", "30 分钟后"),
    todoPresetOption("1h", "1 小时后"),
    todoPresetOption("tonight", tonightPresetLabel()),
    todoPresetOption("tomorrowMorning", "明早 09:00"),
    todoPresetOption("custom", "自定义"),
  ];
}

export function todoPresetOption(id: TodoTimePreset, label: string) {
  const date = todoReminderDate(id, "", "");
  return {
    id,
    label,
    detail: date ? formatTodoReminderTime(date) : "选择日期时间",
  };
}

export function parseTodoNewQuery(
  query: string,
  toolMenuAlias: string,
): TodoNewDraft | null {
  const trimmed = query.trim();
  const aliases = Array.from(new Set(["/", toolMenuAlias || "/"]));

  for (const alias of aliases) {
    const prefixMatch = trimmed.match(
      new RegExp(`^${escapeRegExp(alias)}todo(?:\\s+|$)`, "i"),
    );
    if (!prefixMatch) {
      continue;
    }

    const rest = trimmed.slice(prefixMatch[0].length).trim();
    const newMatch = rest.match(/^new(?:\s+([\s\S]*))?$/i);
    if (!newMatch) {
      return null;
    }

    const content = (newMatch[1] ?? "").trim();
    return todoDraftFromContent(content);
  }

  return null;
}

export function todoListEmptyMessage(query: string, toolMenuAlias: string): string | null {
  const trimmed = query.trim();
  const aliases = Array.from(new Set(["/", toolMenuAlias || "/"]));

  for (const alias of aliases) {
    const prefixMatch = trimmed.match(
      new RegExp(`^${escapeRegExp(alias)}todo(?:\\s+|$)`, "i"),
    );
    if (!prefixMatch) {
      continue;
    }

    const rest = trimmed.slice(prefixMatch[0].length).trim();
    const [mode = "", ...filterParts] = rest.split(/\s+/).filter(Boolean);
    const normalizedMode = mode.toLowerCase();
    const hasFilter = filterParts.length > 0;

    if (normalizedMode === "new") {
      return null;
    }
    if (!normalizedMode) {
      return "当前没有待办";
    }
    if (normalizedMode === "done") {
      return hasFilter ? "没有匹配的已完成待办" : "当前没有已完成待办";
    }
    if (normalizedMode === "overdue") {
      return hasFilter ? "没有匹配的逾期待办" : "当前没有逾期待办";
    }
    if (normalizedMode === "all") {
      return hasFilter ? "没有匹配的待办" : "当前没有待办";
    }
    return "没有匹配的待办";
  }

  return null;
}

export function todoDraftFromContent(content: string): TodoNewDraft {
  const tokens = content.split(/\s+/).filter(Boolean);
  const trailingToken = tokens[tokens.length - 1] ?? "";
  const trailingTime = todoTimeFromTrailingToken(trailingToken);
  if (!trailingTime) {
    const defaultCustomDate = defaultTodoCustomDate();
    return {
      text: content,
      preset: "custom",
      customDate: localDateInputValue(defaultCustomDate),
      customTime: localTimeInputValue(defaultCustomDate),
      hasReminderTime: false,
    };
  }

  const text = content.slice(0, content.length - trailingToken.length).trim();
  return {
    text,
    preset: trailingTime.preset,
    customDate: trailingTime.customDate,
    customTime: trailingTime.customTime,
    hasReminderTime: true,
  };
}

export function todoTimeFromTrailingToken(
  token: string,
): Pick<TodoDraft, "preset" | "customDate" | "customTime"> | null {
  const match = token.trim().match(/^(\d+)(m|h|d)$/i);
  if (!match) {
    return null;
  }

  const amount = Number(match[1]);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return null;
  }

  const unit = match[2].toLowerCase();
  const minutes =
    unit === "m" ? amount : unit === "h" ? amount * 60 : amount * 24 * 60;
  if (!Number.isSafeInteger(minutes) || minutes <= 0) {
    return null;
  }

  if (minutes === 10) {
    return { preset: "10m", customDate: "", customTime: "" };
  }
  if (minutes === 30) {
    return { preset: "30m", customDate: "", customTime: "" };
  }
  if (minutes === 60) {
    return { preset: "1h", customDate: "", customTime: "" };
  }

  const customDate = new Date(Date.now() + minutes * 60_000);
  return {
    preset: "custom",
    customDate: localDateInputValue(customDate),
    customTime: localTimeInputValue(customDate),
  };
}

export function todoDraftReminderPreview(
  preset: TodoTimePreset,
  customDate: string,
  customTime: string,
): string {
  const remindAt = todoReminderDate(preset, customDate, customTime);
  if (!remindAt || remindAt.getTime() <= Date.now() + 60_000) {
    return "请选择提醒时间";
  }
  return `将于 ${formatTodoReminderTime(remindAt)} 提醒`;
}

export function todoReminderDate(
  preset: TodoTimePreset,
  customDate: string,
  customTime: string,
): Date | null {
  const now = new Date();
  if (preset === "10m") {
    return new Date(now.getTime() + 10 * 60_000);
  }
  if (preset === "30m") {
    return new Date(now.getTime() + 30 * 60_000);
  }
  if (preset === "1h") {
    return new Date(now.getTime() + 60 * 60_000);
  }
  if (preset === "tonight") {
    const target = new Date(now);
    target.setHours(20, 0, 0, 0);
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    return target;
  }
  if (preset === "tomorrowMorning") {
    const target = new Date(now);
    target.setDate(target.getDate() + 1);
    target.setHours(9, 0, 0, 0);
    return target;
  }
  if (!customDate || !customTime) {
    return null;
  }
  const parsed = new Date(`${customDate}T${customTime}:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function tonightPresetLabel(): string {
  const now = new Date();
  const tonight = new Date(now);
  tonight.setHours(20, 0, 0, 0);
  return tonight.getTime() <= now.getTime() ? "明晚 20:00" : "今晚 20:00";
}

export function defaultTodoCustomDate(): Date {
  const value = new Date(Date.now() + 30 * 60_000);
  const remainder = value.getMinutes() % 5;
  if (remainder === 0) {
    value.setSeconds(0, 0);
  } else {
    value.setMinutes(value.getMinutes() + (5 - remainder), 0, 0);
  }
  return value;
}
