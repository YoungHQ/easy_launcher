import type {
  SearchSourceSettings,
  SearchWeightSettings,
  EverythingSearchOptions,
  PasswordOptions,
  CustomCommandDraft,
  CustomCommand,
  PhraseDraft,
  Phrase,
  ExclusionRuleDraft,
  WebSearchTemplateDraft,
  WebSearchUrlTemplateCandidate,
  AiProviderModel,
  AiProviderDraft,
  AiAssistantDraft,
  SlashBoardScopeSetting,
} from "../types";
import { normalizeSlashBoardScopeSettings } from "./slashBoardUtils";

export function searchSourcesEqual(left: SearchSourceSettings, right: SearchSourceSettings): boolean {
  return (
    left.apps === right.apps &&
    left.files === right.files &&
    left.calculator === right.calculator &&
    left.system === right.system &&
    left.ai === right.ai &&
    left.phrase === right.phrase &&
    left.webSearch === right.webSearch &&
    left.tools === right.tools
  );
}

export function searchWeightsEqual(left: SearchWeightSettings, right: SearchWeightSettings): boolean {
  return (
    left.apps === right.apps &&
    left.files === right.files &&
    left.calculator === right.calculator &&
    left.system === right.system &&
    left.ai === right.ai &&
    left.phrase === right.phrase &&
    left.webSearch === right.webSearch &&
    left.tools === right.tools
  );
}

export function everythingSearchOptionsEqual(
  left: EverythingSearchOptions,
  right: EverythingSearchOptions,
): boolean {
  return left.fullPath === right.fullPath && left.searchContent === right.searchContent;
}

export function aiProviderModelMatchesExpected(
  model: AiProviderModel,
  expected: AiProviderModel,
): boolean {
  return (
    model.id === expected.id &&
    model.providerId === expected.providerId &&
    model.modelName === expected.modelName &&
    model.enabled === expected.enabled &&
    model.sortOrder === expected.sortOrder
  );
}

export function passwordOptionsEqual(left: PasswordOptions, right: PasswordOptions): boolean {
  return (
    left.length === right.length &&
    left.uppercase === right.uppercase &&
    left.lowercase === right.lowercase &&
    left.digits === right.digits &&
    left.hyphen === right.hyphen &&
    left.underscore === right.underscore &&
    left.special === right.special &&
    left.brackets === right.brackets
  );
}

export function customCommandDraftEqual(left: CustomCommandDraft, right: CustomCommandDraft): boolean {
  return (
    (left.id ?? "") === (right.id ?? "") &&
    left.name === right.name &&
    left.commandType === right.commandType &&
    left.target === right.target &&
    (left.shell ?? null) === (right.shell ?? null) &&
    (left.keepWindow ?? null) === (right.keepWindow ?? null) &&
    (left.executionPolicy ?? null) === (right.executionPolicy ?? null)
  );
}

export function customCommandEqual(left: CustomCommand, right: CustomCommand): boolean {
  return (
    left.id === right.id &&
    left.name === right.name &&
    left.commandType === right.commandType &&
    left.target === right.target &&
    (left.shell ?? null) === (right.shell ?? null) &&
    (left.keepWindow ?? null) === (right.keepWindow ?? null) &&
    (left.executionPolicy ?? null) === (right.executionPolicy ?? null)
  );
}

export function phraseDraftEqual(left: PhraseDraft, right: PhraseDraft): boolean {
  return (
    (left.id ?? "") === (right.id ?? "") &&
    left.title === right.title &&
    left.text === right.text
  );
}

export function phraseEqual(left: Phrase, right: Phrase): boolean {
  return left.id === right.id && left.title === right.title && left.text === right.text;
}

export function exclusionRuleDraftEqual(left: ExclusionRuleDraft, right: ExclusionRuleDraft): boolean {
  return (
    (left.id ?? "") === (right.id ?? "") &&
    left.matchType === right.matchType &&
    left.pattern === right.pattern
  );
}

export function stringArrayEqual(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function slashBoardScopeSettingsEqual(
  left: SlashBoardScopeSetting[],
  right: SlashBoardScopeSetting[],
): boolean {
  const normalizedLeft = normalizeSlashBoardScopeSettings(left);
  const normalizedRight = normalizeSlashBoardScopeSettings(right);
  return (
    normalizedLeft.length === normalizedRight.length &&
    normalizedLeft.every((setting, index) => {
      const other = normalizedRight[index];
      return other && setting.id === other.id && setting.visible === other.visible;
    })
  );
}

export function webSearchTemplateDraftEqual(
  left: WebSearchTemplateDraft,
  right: WebSearchTemplateDraft,
): boolean {
  return (
    (left.id ?? "") === (right.id ?? "") &&
    left.keyword === right.keyword &&
    left.name === right.name &&
    left.urlTemplate === right.urlTemplate
  );
}

export function webSearchUrlCandidatesEqual(
  left: WebSearchUrlTemplateCandidate[],
  right: WebSearchUrlTemplateCandidate[],
): boolean {
  return (
    left.length === right.length &&
    left.every((candidate, index) => {
      const other = right[index];
      return (
        other &&
        candidate.id === other.id &&
        candidate.paramName === other.paramName &&
        candidate.paramValue === other.paramValue &&
        candidate.urlTemplate === other.urlTemplate
      );
    })
  );
}

export function aiProviderDraftEqual(left: AiProviderDraft, right: AiProviderDraft): boolean {
  return (
    (left.id ?? "") === (right.id ?? "") &&
    left.name === right.name &&
    left.providerType === right.providerType &&
    left.baseUrl === right.baseUrl &&
    left.apiKey === right.apiKey &&
    left.enabled === right.enabled &&
    left.sortOrder === right.sortOrder
  );
}

export function aiAssistantDraftExactEqual(left: AiAssistantDraft, right: AiAssistantDraft): boolean {
  return (
    (left.id ?? "") === (right.id ?? "") &&
    left.name === right.name &&
    left.icon === right.icon &&
    left.description === right.description &&
    left.modelProfileId === right.modelProfileId &&
    left.systemPrompt === right.systemPrompt &&
    left.enabled === right.enabled &&
    left.sortOrder === right.sortOrder
  );
}
