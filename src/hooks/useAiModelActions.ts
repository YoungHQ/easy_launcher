import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { aiProviderTestErrorSummary } from "../utils/errorMessage";
import type {
  ActionNoticeAction,
  AiProvider,
  AiProviderDraft,
  AiProviderModel,
  ErrorScope,
} from "../types";

type UseAiModelActionsOptions = {
  selectedAiProvider: AiProvider | null;
  aiProviderDraft: AiProviderDraft;
  aiProviderModels: AiProviderModel[];
  filteredAiProviderModels: AiProviderModel[];
  aiModelSearch: string;
  manualAiModelName: string;
  saveAiProvider: () => Promise<AiProvider | null>;
  setIsFetchingAiModels: Dispatch<SetStateAction<boolean>>;
  setAiProviderModels: Dispatch<SetStateAction<AiProviderModel[]>>;
  setAiProviderTestError: Dispatch<SetStateAction<string | null>>;
  setLastTestedAiProviderId: Dispatch<SetStateAction<string | null>>;
  setManualAiModelName: Dispatch<SetStateAction<string>>;
  invokeWithError: <T>(
    scope: ErrorScope,
    title: string,
    operation: () => Promise<T>,
  ) => Promise<T | null>;
  setActionMessage: (message: string) => void;
  setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useAiModelActions({
  selectedAiProvider,
  aiProviderDraft,
  aiProviderModels,
  filteredAiProviderModels,
  aiModelSearch,
  manualAiModelName,
  saveAiProvider,
  setIsFetchingAiModels,
  setAiProviderModels,
  setAiProviderTestError,
  setLastTestedAiProviderId,
  setManualAiModelName,
  invokeWithError,
  setActionMessage,
  setActionMessageWithActions,
  showError,
  clearError,
}: UseAiModelActionsOptions) {
  async function fetchModelsForProvider(targetProvider: AiProvider, successMessage?: string) {
    setIsFetchingAiModels(true);
    try {
      const models = await invoke<AiProviderModel[]>("fetch_ai_provider_models", {
        providerId: targetProvider.id,
      });
      setAiProviderModels((current) => [
        ...current.filter((model) => model.providerId !== targetProvider.id),
        ...models,
      ]);
      setActionMessage(successMessage ?? `已获取 ${models.length} 个模型，请勾选需要启用的模型`);
      setAiProviderTestError(null);
      setLastTestedAiProviderId(targetProvider.id);
      clearError();
      return models;
    } catch (error) {
      const summary = aiProviderTestErrorSummary(
        error,
        "无法从该服务获取模型。你可以手动添加模型名称。",
        targetProvider.apiKey || aiProviderDraft.apiKey,
      );
      setAiProviderTestError(summary);
      showError("AI", "无法从该服务获取模型。你可以手动添加模型名称。", summary);
      return null;
    } finally {
      setIsFetchingAiModels(false);
    }
  }

  async function fetchAiProviderModels() {
    let targetProvider = selectedAiProvider;
    if (!targetProvider) {
      targetProvider = await saveAiProvider();
    }
    if (!targetProvider) {
      return;
    }
    await fetchModelsForProvider(targetProvider);
  }

  async function saveAndTestAiProvider() {
    const provider = await saveAiProvider();
    if (!provider) {
      return;
    }

    const models = await fetchModelsForProvider(provider, "供应商已保存并测试通过");
    if (models && models.length === 0) {
      setActionMessage("供应商已保存并连接成功，但没有返回模型");
    }
  }

  async function addManualAiProviderModel() {
    const modelName = manualAiModelName.trim();
    if (!modelName) {
      showError("AI", "请输入模型名称");
      return;
    }
    let targetProvider = selectedAiProvider;
    if (!targetProvider) {
      targetProvider = await saveAiProvider();
    }
    if (!targetProvider) {
      showError("AI", "请先保存供应商，再添加模型");
      return;
    }
    try {
      const previousModel =
        aiProviderModels.find(
          (item) => item.providerId === targetProvider.id && item.modelName === modelName,
        ) ?? null;
      const model = await invoke<AiProviderModel>("save_ai_provider_model", {
        input: {
          id: previousModel?.id,
          providerId: targetProvider.id,
          modelName,
          enabled: true,
          sortOrder:
            previousModel?.sortOrder ??
            aiProviderModels.filter((item) => item.providerId === targetProvider.id).length,
        },
      });
      setAiProviderModels((current) => [
        ...current.filter(
          (item) =>
            !(item.providerId === model.providerId && item.modelName === model.modelName),
        ),
        model,
      ]);
      setManualAiModelName("");
      if (previousModel?.enabled) {
        setActionMessage(`模型已启用：${model.modelName}`);
      } else {
        setActionMessageWithActions(`模型已启用：${model.modelName}`, [
          {
            id: "restoreManualAiProviderModel",
            label: "撤销",
            previousModel,
            expectedModel: model,
          },
        ]);
      }
      clearError();
    } catch (error) {
      showError("AI", "手动添加模型失败", error);
    }
  }

  async function toggleAiProviderModel(model: AiProviderModel, enabled: boolean) {
    const previousEnabled = model.enabled;
    await invokeWithError("AI", "模型启用状态更新失败", async () => {
      const updated = await invoke<AiProviderModel>("set_ai_provider_model_enabled", {
        providerId: model.providerId,
        modelName: model.modelName,
        enabled,
      });
      setAiProviderModels((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      const message = enabled ? `模型已启用：${model.modelName}` : `模型已停用：${model.modelName}`;
      if (previousEnabled === enabled) {
        setActionMessage(message);
      } else {
        setActionMessageWithActions(message, [
          {
            id: "restoreAiProviderModelEnabled",
            label: "撤销",
            providerId: model.providerId,
            modelName: model.modelName,
            enabled: previousEnabled,
            expectedEnabled: enabled,
          },
        ]);
      }
      clearError();
    });
  }

  async function enableFirstFilteredAiProviderModel() {
    if (!selectedAiProvider) {
      showError("AI", "请先选择供应商");
      return;
    }

    const firstModel = filteredAiProviderModels[0];
    if (!firstModel) {
      showError("AI", aiModelSearch.trim() ? "没有匹配的模型" : "没有可启用的模型");
      return;
    }

    if (firstModel.enabled) {
      setActionMessage(`模型已启用：${firstModel.modelName}`);
      clearError();
      return;
    }

    await toggleAiProviderModel(firstModel, true);
  }

  return {
    fetchModelsForProvider,
    fetchAiProviderModels,
    saveAndTestAiProvider,
    addManualAiProviderModel,
    toggleAiProviderModel,
    enableFirstFilteredAiProviderModel,
  };
}
