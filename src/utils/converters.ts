import type {
  CustomCommand,
  CustomCommandDraft,
  Phrase,
  PhraseDraft,
  WebSearchTemplate,
  WebSearchTemplateDraft,
  ExclusionRule,
  ExclusionRuleDraft,
  AiProvider,
  AiProviderDraft,
  AiAssistant,
  AiAssistantDraft,
} from "../types";
import { normalizeExclusionMatchType } from "./exclusionUtils";

export function customCommandToDraft(command: CustomCommand): CustomCommandDraft {
  return {
    id: command.id,
    name: command.name,
    commandType: command.commandType,
    target: command.target,
    shell: command.shell,
    keepWindow: command.keepWindow,
    executionPolicy: command.executionPolicy,
  };
}

export function phraseToDraft(phrase: Phrase): PhraseDraft {
  return {
    id: phrase.id,
    title: phrase.title,
    text: phrase.text,
  };
}

export function webSearchTemplateToDraft(template: WebSearchTemplate): WebSearchTemplateDraft {
  return {
    id: template.id,
    keyword: template.keyword,
    name: template.name,
    urlTemplate: template.urlTemplate,
  };
}

export function exclusionRuleToDraft(rule: ExclusionRule): ExclusionRuleDraft {
  return {
    id: rule.id,
    matchType: normalizeExclusionMatchType(rule.matchType, rule.pattern),
    pattern: rule.pattern,
  };
}

export function providerToDraft(provider: AiProvider): AiProviderDraft {
  return {
    id: provider.id,
    name: provider.name,
    providerType: provider.providerType,
    baseUrl: provider.baseUrl,
    apiKey: provider.apiKey,
    enabled: provider.enabled,
    sortOrder: provider.sortOrder,
  };
}

export function assistantToDraft(assistant: AiAssistant): AiAssistantDraft {
  return {
    id: assistant.id,
    name: assistant.name,
    icon: assistant.icon,
    description: assistant.description,
    modelProfileId: assistant.modelProfileId,
    systemPrompt: assistant.systemPrompt,
    enabled: assistant.enabled,
    sortOrder: assistant.sortOrder,
  };
}
