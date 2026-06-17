export function normalizeAliasForConflict(value: string): string {
  return value.split(/\s+/).filter(Boolean).join(" ").toLowerCase();
}

export function normalizeNameForConflict(value: string): string {
  return value.trim().toLowerCase();
}
