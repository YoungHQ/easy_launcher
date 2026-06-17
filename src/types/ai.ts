// AI 相关类型定义

export type AiModelProfile = {
  id: string;
  providerType: "openai" | "anthropic" | "google" | "openai_compatible";
  name: string;
  baseUrl: string;
  apiKey: string;
  modelName: string;
  temperature?: number | null;
  topP?: number | null;
  maxTokens?: number | null;
  presencePenalty?: number | null;
  frequencyPenalty?: number | null;
  stream: boolean;
  enabled: boolean;
  sortOrder: number;
  lastUsedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AiProvider = {
  id: string;
  name: string;
  providerType: "openai_compatible";
  baseUrl: string;
  apiKey: string;
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type AiProviderDraft = {
  id?: string;
  name: string;
  providerType: "openai_compatible";
  baseUrl: string;
  apiKey: string;
  enabled: boolean;
  sortOrder: number;
};

export type AiProviderTemplate = {
  id: string;
  label: string;
  name: string;
  baseUrl: string;
  detail: string;
};

export type AiProviderSetupStepState = "done" | "current" | "pending" | "error";

export type AiProviderSetupStep = {
  id: string;
  label: string;
  detail: string;
  state: AiProviderSetupStepState;
};

export type AiProviderSetupAction = {
  label: string;
  title: string;
  disabled?: boolean;
  onClick: () => void | Promise<void>;
};

export type AiProviderModel = {
  id: string;
  providerId: string;
  modelName: string;
  enabled: boolean;
  sortOrder: number;
  lastUsedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AiSelectionAction = {
  assistantId: string;
  assistantName: string;
  assistantIcon: string;
  assistantDescription: string;
  assistantModelProfileId: string;
  systemPrompt: string;
  assistantEnabled: boolean;
  showInSelection: boolean;
  selectionLabel: string;
  sortOrder: number;
  lastProviderId?: string | null;
  lastModelName?: string | null;
};

export type AiAssistant = {
  id: string;
  name: string;
  icon: string;
  description: string;
  modelProfileId: string;
  systemPrompt: string;
  enabled: boolean;
  sortOrder: number;
  lastUsedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AiAssistantDraft = {
  id?: string;
  name: string;
  icon: string;
  description: string;
  modelProfileId: string;
  systemPrompt: string;
  enabled: boolean;
  sortOrder: number;
};

export type AiPromptTemplate = {
  id: string;
  label: string;
  prompt: string;
};

export type CustomAiPromptTemplate = AiPromptTemplate;

export type AiAssistantIconPreset = {
  id: string;
  zhLabel: string;
  enLabel: string;
};

export type AiConversation = {
  id: string;
  assistantId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt?: string | null;
};

export type AiMessage = {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  status: "streaming" | "complete" | "error";
  error?: string | null;
  createdAt: string;
};

export type AiChatStarted = {
  requestId: string;
  conversationId: string;
  userMessage: AiMessage;
  assistantMessage: AiMessage;
};

export type AiChatDeltaEvent = {
  requestId: string;
  conversationId: string;
  messageId: string;
  delta: string;
};

export type AiChatDoneEvent = {
  requestId: string;
  conversationId: string;
  messageId: string;
  content: string;
};

export type AiChatErrorEvent = {
  requestId: string;
  conversationId: string;
  messageId: string;
  error: string;
};

export type AiSettingsTab = "providers" | "assistants";
