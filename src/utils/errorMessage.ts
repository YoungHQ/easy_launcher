export function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "string" && error.trim()) {
    return error.trim();
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }

  return fallback;
}

export function aiProviderTestErrorSummary(error: unknown, fallback: string, apiKey: string): string {
  let message = errorMessage(error, fallback).replace(/\s+/g, " ").trim() || fallback;
  const trimmedApiKey = apiKey.trim();

  if (trimmedApiKey.length >= 6) {
    message = message.split(trimmedApiKey).join("[API Key 已隐藏]");
  }

  message = message
    .replace(/Bearer\s+[A-Za-z0-9._-]{12,}/gi, "Bearer [已隐藏]")
    .replace(/sk-[A-Za-z0-9_-]{12,}/g, "sk-[已隐藏]");

  return message.length > 240 ? `${message.slice(0, 237)}...` : message;
}
