import type { WebSearchUrlTemplateCandidate } from "../types";

export function webSearchTemplateCandidatesFromUrl(value: string): WebSearchUrlTemplateCandidate[] {
  try {
    const url = new URL(value.trim());
    const seenParams = new Set<string>();
    const candidates: WebSearchUrlTemplateCandidate[] = [];
    url.searchParams.forEach((paramValue, paramName) => {
      if (seenParams.has(paramName) || !paramValue.trim()) {
        return;
      }
      seenParams.add(paramName);
      candidates.push({
        id: `${paramName}:${candidates.length}`,
        paramName,
        paramValue,
        keyword: webSearchKeywordFromUrl(url),
        name: webSearchNameFromUrl(url),
        urlTemplate: urlTemplateForSearchParam(url, paramName),
      });
    });
    return candidates;
  } catch {
    return [];
  }
}

export function urlTemplateForSearchParam(url: URL, paramName: string): string {
  const templated = new URL(url.toString());
  templated.searchParams.set(paramName, "{query}");
  return templated.toString().replace(/%7Bquery%7D/gi, "{query}");
}

export function webSearchNameFromUrl(url: URL): string {
  return url.hostname.replace(/^www\./i, "") || "Web";
}

export function webSearchKeywordFromUrl(url: URL): string {
  const host = url.hostname.replace(/^www\./i, "").toLowerCase();
  const firstPart = host.split(".").find(Boolean) ?? "web";
  return firstPart.replace(/[^a-z0-9_-]/g, "").slice(0, 24) || "web";
}

export function commandNameFromUrl(value: string): string {
  try {
    const url = new URL(value);
    return url.hostname.replace(/^www\./i, "") || previewText(value, 30);
  } catch {
    return previewText(value, 30);
  }
}

export function previewText(value: string, maxChars: number): string {
  const chars = Array.from(value.trim());
  if (chars.length <= maxChars) {
    return chars.join("");
  }
  return `${chars.slice(0, Math.max(1, maxChars - 3)).join("")}...`;
}

export function fileNameFromPath(path: string): string {
  const trimmed = path.trim();
  const parts = trimmed.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] ?? trimmed;
}

export function firstClipboardToken(text: string): string {
  return text.trim().split(/\s+/)[0] ?? "";
}
