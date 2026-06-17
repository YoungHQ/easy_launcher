export function previewDisplayText(text: string, limit: number): string {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= limit) {
    return compact;
  }
  return `${compact.slice(0, Math.max(0, limit - 1))}…`;
}

export function formatFileSize(sizeBytes?: number | null): string | null {
  if (sizeBytes === null || sizeBytes === undefined) {
    return null;
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = sizeBytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const formatted = unitIndex === 0 ? `${value}` : value.toFixed(value >= 10 ? 1 : 2);
  return `${formatted.replace(/\.0+$/, "")} ${units[unitIndex]}`;
}
