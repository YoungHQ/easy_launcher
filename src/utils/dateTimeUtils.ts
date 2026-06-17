export function localDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function localTimeInputValue(date: Date): string {
  const hours = `${date.getHours()}`.padStart(2, "0");
  const minutes = `${date.getMinutes()}`.padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function localDateTimeInputValue(date: Date): string {
  return `${localDateInputValue(date)} ${localTimeInputValue(date)}`;
}

export function parsePromptLocalDateTime(value: string): Date | null {
  const normalized = value.trim().replace(" ", "T");
  const parsed = new Date(normalized.length === 16 ? `${normalized}:00` : normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatTodoReminderTime(date: Date): string {
  return date.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatModifiedTime(unixSeconds?: number | null): string | null {
  if (!unixSeconds) {
    return null;
  }

  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}
