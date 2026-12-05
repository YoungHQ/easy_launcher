import type {
  AiProvider,
  AiProviderDraft,
  AiProviderModel,
  AiProviderSetupStep,
  AiProviderSetupAction,
  AiProviderTemplate,
} from "../../types/ai";
import type { NavMove } from "../../types/common";
import type { DisplayLanguage } from "../../i18n/language";
import type { SortableKeyboardMove } from "../../hooks/useSortableList";
import {
  TemplatePickerActions,
  AiProviderFormActions,
  OrderControls,
  SettingsEmpty,
} from "./shared";

type AiProviderSectionProps = {
  // Provider state
  aiProviders: AiProvider[];
  aiProviderDraft: AiProviderDraft;
  setAiProviderDraft: React.Dispatch<React.SetStateAction<AiProviderDraft>>;
  selectedAiProvider: AiProvider | null;
  aiProviderDraftStatus: string;
  aiProviderDraftChanged: boolean;
  aiProviderNameSuggestion: { name: string; detail: string } | null;
  aiProviderTestError: string | null;
  showAiApiKey: boolean;
  setShowAiApiKey: React.Dispatch<React.SetStateAction<boolean>>;

  // Model state
  aiProviderModels: AiProviderModel[];
  aiModelSearch: string;
  setAiModelSearch: (search: string) => void;
  manualAiModelName: string;
  setManualAiModelName: (name: string) => void;
  isFetchingAiModels: boolean;
  filteredAiProviderModels: AiProviderModel[];
  enabledModelCountByProvider: Record<string, number>;

  // Setup flow
  aiProviderSetupSteps: AiProviderSetupStep[];
  aiProviderSetupAction: AiProviderSetupAction;

  // Sorting state
  aiProviderSettingsRows: AiProvider[];
  draggedAiProviderId: string | null;
  setDraggedAiProviderId: (id: string | null) => void;
  aiProviderKeyboardMove: SortableKeyboardMove<AiProvider> | null;

  // Templates
  aiProviderTemplates: AiProviderTemplate[];

  // UI settings
  displayLanguage: DisplayLanguage;

  // Actions
  applyAiProviderTemplate: (template: AiProviderTemplate) => void;
  pasteAiBaseUrlFromClipboard: () => Promise<void>;
  pasteAiApiKeyFromClipboard: () => Promise<void>;
  handleAiProviderFieldKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  saveAiProvider: () => Promise<AiProvider | null>;
  saveAndTestAiProvider: () => Promise<void>;
  applyAiProviderNameSuggestion: () => void;
  copyAiProviderTestError: () => Promise<void>;
  editAiProvider: (provider: AiProvider) => void;
  deleteAiProvider: (id: string) => Promise<void>;
  newAiProviderDraft: () => void;
  moveAiProvider: (providerId: string, move: NavMove) => void;
  handleAiProviderPointerDown: (event: React.PointerEvent<HTMLElement>, providerId: string) => void;
  handleAiProviderPointerEnter: (targetId: string) => void;
  handleAiProviderSortKeyDown: (event: React.KeyboardEvent<HTMLElement>, providerId: string) => void;

  // Model actions
  fetchAiProviderModels: () => Promise<void>;
  addManualAiProviderModel: () => Promise<void>;
  toggleAiProviderModel: (model: AiProviderModel, enabled: boolean) => Promise<void>;
  enableFirstFilteredAiProviderModel: () => Promise<void>;
  focusSettingsTarget: (target: string) => void;
};

export function AiProviderSection({
  aiProviders,
  aiProviderDraft,
  setAiProviderDraft,
  selectedAiProvider,
  aiProviderDraftStatus,
  aiProviderDraftChanged,
  aiProviderNameSuggestion,
  aiProviderTestError,
  showAiApiKey,
  setShowAiApiKey,
  aiProviderModels,
  aiModelSearch,
  setAiModelSearch,
  manualAiModelName,
  setManualAiModelName,
  isFetchingAiModels,
  filteredAiProviderModels,
  enabledModelCountByProvider,
  aiProviderSetupSteps,
  aiProviderSetupAction,
  aiProviderSettingsRows,
  draggedAiProviderId,
  setDraggedAiProviderId,
  aiProviderKeyboardMove,
  aiProviderTemplates,
  displayLanguage,
  applyAiProviderTemplate,
  pasteAiBaseUrlFromClipboard,
  pasteAiApiKeyFromClipboard,
  handleAiProviderFieldKeyDown,
  saveAiProvider,
  saveAndTestAiProvider,
  applyAiProviderNameSuggestion,
  copyAiProviderTestError,
  editAiProvider,
  deleteAiProvider,
  newAiProviderDraft,
  moveAiProvider,
  handleAiProviderPointerDown,
  handleAiProviderPointerEnter,
  handleAiProviderSortKeyDown,
  fetchAiProviderModels,
  addManualAiProviderModel,
  toggleAiProviderModel,
  enableFirstFilteredAiProviderModel,
  focusSettingsTarget,
}: AiProviderSectionProps) {
  return (
    <>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>AI 服务供应商</strong>
          <small>OpenAI 兼容接口 · {aiProviders.length} 个供应商</small>
        </div>
        {aiProviderDraft.id ? (
          <div className="aiEditorForm">
            <TemplatePickerActions
              label="服务"
              ariaLabel="AI 供应商模板"
              recentKey="aiProviderTemplates"
              visibleCount={3}
              actions={[
                ...aiProviderTemplates.map((template) => ({
                  id: template.id,
                  label: template.label,
                  title: template.detail,
                  onClick: () => applyAiProviderTemplate(template),
                })),
                {
                  id: "pasteBaseUrl",
                  label: "粘贴 Base URL",
                  className: "secondaryButton",
                  title: "仅在点击时读取剪贴板",
                  pinned: true,
                  onClick: pasteAiBaseUrlFromClipboard,
                },
              ]}
            />
            <div className="aiConfigLine aiProviderLine">
              <input
                data-settings-focus="aiProviderName"
                aria-label="供应商名称"
                value={aiProviderDraft.name}
                onChange={(event) =>
                  setAiProviderDraft((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                onKeyDown={handleAiProviderFieldKeyDown}
                placeholder="供应商名称"
              />
              <input
                data-settings-focus="aiBaseUrl"
                aria-label="供应商 Base URL"
                value={aiProviderDraft.baseUrl}
                onChange={(event) => {
                  const baseUrl = event.target.value;
                  setAiProviderDraft((current) => ({
                    ...current,
                    baseUrl,
                  }));
                }}
                onKeyDown={handleAiProviderFieldKeyDown}
                placeholder="Base URL"
              />
              <span className="aiSecretInput">
                <input
                  data-settings-focus="aiApiKey"
                  aria-label="供应商 API Key"
                  type={showAiApiKey ? "text" : "password"}
                  value={aiProviderDraft.apiKey}
                  onChange={(event) => {
                    setAiProviderDraft((current) => ({
                      ...current,
                      apiKey: event.target.value,
                    }));
                  }}
                  onKeyDown={handleAiProviderFieldKeyDown}
                  placeholder="API Key"
                />
                <button type="button" onClick={() => setShowAiApiKey((visible) => !visible)}>
                  {showAiApiKey ? "隐藏" : "显示"}
                </button>
                <button
                  type="button"
                  title="仅在点击时读取剪贴板"
                  onClick={pasteAiApiKeyFromClipboard}
                >
                  粘贴
                </button>
              </span>
              <AiProviderFormActions
                isTesting={isFetchingAiModels}
                onSave={saveAiProvider}
                onSaveAndTest={saveAndTestAiProvider}
              />
            </div>
            {aiProviderDraftStatus ? (
              <small
                className={
                  aiProviderDraftChanged
                    ? "settingsHint draftStatus dirty"
                    : "settingsHint draftStatus"
                }
              >
                {aiProviderDraftStatus}
              </small>
            ) : null}
            <div className="aiProviderSetupFlow" aria-label="AI 供应商配置流程">
              <div className="aiProviderSetupSteps">
                {aiProviderSetupSteps.map((step, index) => (
                  <span
                    className={`aiProviderSetupStep ${step.state}`}
                    key={step.id}
                    aria-current={step.state === "current" ? "step" : undefined}
                    title={step.detail}
                  >
                    <span className="aiProviderSetupIndex">{index + 1}</span>
                    <span className="aiProviderSetupText">
                      <strong>{step.label}</strong>
                      <small>{step.detail}</small>
                    </span>
                  </span>
                ))}
              </div>
              <button
                type="button"
                className="aiProviderSetupAction"
                disabled={aiProviderSetupAction.disabled}
                title={aiProviderSetupAction.title}
                onClick={() => {
                  void aiProviderSetupAction.onClick();
                }}
              >
                {aiProviderSetupAction.label}
              </button>
            </div>
            {aiProviderNameSuggestion &&
            aiProviderDraft.name.trim() !== aiProviderNameSuggestion.name ? (
              <div className="aiProviderSuggestion">
                <span>
                  建议名称：<strong>{aiProviderNameSuggestion.name}</strong>
                  <small>{aiProviderNameSuggestion.detail}</small>
                </span>
                <button type="button" onClick={applyAiProviderNameSuggestion}>
                  采用
                </button>
              </div>
            ) : null}
            {aiProviderTestError ? (
              <div className="aiProviderTestError">
                <span>
                  <strong>测试失败</strong>
                  <small title={aiProviderTestError}>{aiProviderTestError}</small>
                </span>
                <button type="button" onClick={copyAiProviderTestError}>
                  复制错误
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="aiSettingsList">
          {aiProviderSettingsRows.map((provider, index) => {
            const isFirst = index === 0;
            const isLast = index === aiProviderSettingsRows.length - 1;
            const isKeyboardMoving = aiProviderKeyboardMove?.id === provider.id;
            return (
              <div
                className={[
                  "aiSettingsItem providerItem sortableSettingsItem",
                  selectedAiProvider?.id === provider.id ? "active" : "",
                  draggedAiProviderId === provider.id ? "dragging" : "",
                  isKeyboardMoving ? "keyboardMoving" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                key={provider.id}
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) {
                    return;
                  }
                  handleAiProviderSortKeyDown(event, provider.id);
                }}
                onPointerEnter={() => handleAiProviderPointerEnter(provider.id)}
                onPointerUp={() => setDraggedAiProviderId(null)}
              >
                <span
                  className="selectionActionHandle sortableHandle"
                  role="button"
                  tabIndex={0}
                  aria-label={`${provider.name} 排序手柄`}
                  aria-pressed={isKeyboardMoving}
                  onPointerDown={(event) =>
                    handleAiProviderPointerDown(event, provider.id)
                  }
                  onKeyDown={(event) => handleAiProviderSortKeyDown(event, provider.id)}
                >
                  <span />
                  <span />
                  <span />
                </span>
                <span>
                  <strong>{provider.name}</strong>
                  <small>
                    {provider.baseUrl || "未配置地址"} ·{" "}
                    {enabledModelCountByProvider[provider.id] ?? 0} 个启用模型
                  </small>
                </span>
                <OrderControls
                  label={provider.name}
                  isFirst={isFirst}
                  isLast={isLast}
                  onMove={(move) => moveAiProvider(provider.id, move)}
                />
                <button type="button" onClick={() => editAiProvider(provider)}>
                  选择/编辑
                </button>
                <button type="button" onClick={() => deleteAiProvider(provider.id)}>
                  删除
                </button>
              </div>
            );
          })}
          <button className="sourceToggle" type="button" onClick={newAiProviderDraft}>
            新建供应商
          </button>
        </div>
      </div>

      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>模型管理</strong>
          <small>
            当前供应商：{selectedAiProvider?.name ?? "未选择供应商"}
          </small>
        </div>
        <div className="aiConfigLine aiModelManagerLine">
          <input
            data-settings-focus="aiModelSearch"
            aria-label="模型搜索"
            value={aiModelSearch}
            onChange={(event) => setAiModelSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void enableFirstFilteredAiProviderModel();
              }
            }}
            placeholder="搜索模型"
          />
          <input
            data-settings-focus="manualAiModelName"
            aria-label="手动添加模型"
            value={manualAiModelName}
            onChange={(event) => setManualAiModelName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void addManualAiProviderModel();
              }
            }}
            placeholder="手动添加模型"
          />
          <button
            type="button"
            onClick={fetchAiProviderModels}
            disabled={isFetchingAiModels}
          >
            {isFetchingAiModels ? "获取中" : "获取当前供应商模型"}
          </button>
          <button type="button" onClick={addManualAiProviderModel}>
            手动添加模型
          </button>
        </div>
        <div className="aiModelChecklist">
          {filteredAiProviderModels.map((model) => (
            <label className="aiModelCheck" key={model.id}>
              <input
                type="checkbox"
                checked={model.enabled}
                onChange={(event) => toggleAiProviderModel(model, event.target.checked)}
              />
              <span>{model.modelName}</span>
            </label>
          ))}
        </div>
        {filteredAiProviderModels.length === 0 ? (
          <SettingsEmpty
            title={selectedAiProvider ? "暂无模型" : "未选择供应商"}
            detail={
              selectedAiProvider
                ? "可以从当前供应商获取模型，或手动添加模型名称。"
                : "先保存并测试供应商，再启用模型。"
            }
            actions={
              selectedAiProvider
                ? [
                    {
                      id: "fetchModels",
                      label: isFetchingAiModels ? "获取中" : "获取模型",
                      disabled: isFetchingAiModels,
                      onClick: fetchAiProviderModels,
                    },
                    {
                      id: "manualModel",
                      label: "手动添加",
                      onClick: () => focusSettingsTarget("manualAiModelName"),
                    },
                  ]
                : [
                    {
                      id: "saveAndTest",
                      label: isFetchingAiModels ? "测试中" : "保存并测试",
                      disabled: isFetchingAiModels,
                      onClick: saveAndTestAiProvider,
                    },
                  ]
            }
          />
        ) : null}
      </div>
    </>
  );
}
