import type { AiAssistant, AiProvider, AiProviderModel, AiModelProfile, AiProviderTemplate } from "../types";
import { MODEL_BINDING_SEPARATOR } from "../constants/ai";
import { isUrlLike } from "./validators";
import { aiAssistantIconPresets } from "../constants/aiAssistantIconPresets";

export function modelBindingValue(providerId: string, modelName: string): string {
  return `${providerId}${MODEL_BINDING_SEPARATOR}${modelName}`;
}

export function parseModelBindingValue(value: string): { providerId: string; modelName: string } | null {
  const separatorIndex = value.indexOf(MODEL_BINDING_SEPARATOR);
  if (separatorIndex < 0) {
    return null;
  }

  const providerId = value.slice(0, separatorIndex).trim();
  const modelName = value.slice(separatorIndex + MODEL_BINDING_SEPARATOR.length).trim();
  return providerId && modelName ? { providerId, modelName } : null;
}

export function providerModelProfileId(providerId: string, modelName: string): string {
  return `ai-model-profile:${providerId}:${encodeURIComponent(modelName)}`;
}

export function profileIdToModelBindingValue(
  profileId: string,
  profiles: AiModelProfile[],
  providers: AiProvider[],
  enabledModels: AiProviderModel[],
): string {
  if (parseModelBindingValue(profileId)) {
    return profileId;
  }

  const generatedProfileModel = enabledModels.find(
    (model) => providerModelProfileId(model.providerId, model.modelName) === profileId,
  );
  if (generatedProfileModel) {
    return modelBindingValue(generatedProfileModel.providerId, generatedProfileModel.modelName);
  }

  const profile = profiles.find((item) => item.id === profileId);
  if (!profile) {
    const firstModel = enabledModels[0];
    return firstModel ? modelBindingValue(firstModel.providerId, firstModel.modelName) : "";
  }

  const provider = providers.find(
    (item) => item.baseUrl.trim() === profile.baseUrl.trim() && item.providerType === "openai_compatible",
  );
  if (!provider) {
    const firstModel = enabledModels[0];
    return firstModel ? modelBindingValue(firstModel.providerId, firstModel.modelName) : "";
  }

  const matchingModel = enabledModels.find(
    (model) => model.providerId === provider.id && model.modelName === profile.modelName,
  );
  return matchingModel ? modelBindingValue(provider.id, matchingModel.modelName) : "";
}

export function assistantModelSummary(
  assistant: AiAssistant,
  profiles: AiModelProfile[],
  providers: AiProvider[],
  models: AiProviderModel[],
): string {
  const bindingValue = profileIdToModelBindingValue(
    assistant.modelProfileId,
    profiles,
    providers,
    models,
  );
  const binding = parseModelBindingValue(bindingValue);
  if (!binding) {
    return "未绑定可用模型";
  }
  const provider = providers.find((item) => item.id === binding.providerId);
  return `${provider?.name ?? "未知供应商"} / ${binding.modelName}`;
}

export function inferProviderName(baseUrl: string): string {
  const withoutScheme = baseUrl.trim().replace(/^https?:\/\//i, "");
  const host = withoutScheme.split("/")[0]?.split("@").pop()?.split(":")[0] ?? "";
  const parts = host.split(".").filter(Boolean);
  if (parts.length >= 3 && parts[0].toLowerCase() === "api") {
    return parts[1];
  }
  if (parts.length >= 2) {
    return parts[parts.length - 2];
  }
  return host;
}

export function aiProviderNameSuggestionForBaseUrl(
  baseUrl: string,
  templates: AiProviderTemplate[],
): { name: string; detail: string } | null {
  const trimmed = baseUrl.trim();
  if (!isUrlLike(trimmed)) {
    return null;
  }

  const matchedTemplate = aiProviderTemplateForBaseUrl(trimmed, templates);
  if (matchedTemplate) {
    return {
      name: matchedTemplate.name,
      detail: `匹配内置服务模板：${matchedTemplate.detail}`,
    };
  }

  const inferredName = inferProviderName(trimmed);
  if (!inferredName) {
    return null;
  }

  return {
    name: inferredName,
    detail: "根据 Base URL host 推断，点击后才填入名称",
  };
}

export function aiProviderTemplateForBaseUrl(
  baseUrl: string,
  templates: AiProviderTemplate[],
): AiProviderTemplate | null {
  try {
    const input = new URL(baseUrl);
    return (
      templates.find((template) => {
        const templateUrl = new URL(template.baseUrl);
        return (
          input.hostname.toLowerCase() === templateUrl.hostname.toLowerCase() &&
          input.port === templateUrl.port
        );
      }) ?? null
    );
  } catch {
    return null;
  }
}

export function assistantIconLabel(icon: string, displayLanguage: string): string {
  const normalized = normalizeAssistantIconId(icon);
  const preset = aiAssistantIconPresets.find((item) => item.id === normalized);
  if (preset) {
    return displayLanguage === "en-US" ? preset.enLabel : preset.zhLabel;
  }
  return icon.trim() || "AI";
}

export function assistantIconInputValue(icon: string, displayLanguage: string): string {
  if (!icon.trim()) {
    return "";
  }
  return assistantIconLabel(icon, displayLanguage);
}

export function normalizeAssistantIconId(icon: string): string {
  const trimmed = icon.trim();
  switch (trimmed) {
    case "AI":
    case "ai":
      return "ai";
    case "译":
    case "TR":
    case "translation":
      return "translation";
    case "摘":
    case "SUM":
    case "summary":
      return "summary";
    case "问":
    case "Q":
    case "question":
      return "question";
    case "解":
    case "EX":
    case "explain":
      return "explain";
    case "润":
    case "POL":
    case "polish":
      return "polish";
    case "要":
    case "点":
    case "KEY":
    case "points":
      return "points";
    default:
      return trimmed;
  }
}

export function cleanedSelectionText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
