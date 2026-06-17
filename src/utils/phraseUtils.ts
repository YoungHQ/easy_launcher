import type { PhraseDraft } from "../types";
import { PHRASE_TITLE_MAX_CHARS } from "../constants/ui";

export function phraseInputFromText(
  text: string,
  existingPhrases: Array<{ title: string }> = [],
  titleSeed = text,
): PhraseDraft {
  const normalizedText = text.trim();
  const existingTitles = existingPhrases.map((phrase) => phrase.title);
  return {
    title: uniquePhraseTitle(phraseTitleFromText(titleSeed || normalizedText), existingTitles),
    text: normalizedText,
  };
}

export function phraseTitleFromText(text: string): string {
  const firstLine =
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean) ?? "";
  const plainLine = firstLine
    .replace(/^#{1,6}\s+/, "")
    .replace(/^[-*+>]\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return truncatePhraseTitle(plainLine || "未命名短语");
}

export function uniquePhraseTitle(title: string, existingTitles: string[]): string {
  const normalizedExisting = new Set(
    existingTitles.map((existingTitle) => existingTitle.trim().toLowerCase()).filter(Boolean),
  );
  const baseTitle = truncatePhraseTitle(title || "未命名短语");

  if (!normalizedExisting.has(baseTitle.toLowerCase())) {
    return baseTitle;
  }

  for (let index = 2; index < 1000; index += 1) {
    const suffix = ` ${index}`;
    const candidate = `${truncatePhraseTitle(
      baseTitle,
      PHRASE_TITLE_MAX_CHARS - suffix.length,
    )}${suffix}`;
    if (!normalizedExisting.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  return `${truncatePhraseTitle(baseTitle, PHRASE_TITLE_MAX_CHARS - 4)} 999`;
}

export function truncatePhraseTitle(value: string, maxChars = PHRASE_TITLE_MAX_CHARS): string {
  const chars = Array.from(value.trim());
  return chars.slice(0, Math.max(1, maxChars)).join("");
}
