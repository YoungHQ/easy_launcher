import type {
  AiAssistant,
  AiAssistantDraft,
  AiAssistantIconPreset,
  AiProvider,
  AiProviderModel,
  AiModelProfile,
  AiPromptTemplate,
  CustomAiPromptTemplate,
} from "../../types/ai";
import type { NavMove } from "../../types/common";
import type { DisplayLanguage } from "../../i18n/language";
import type { SortableKeyboardMove } from "../../hooks/useSortableList";
import {
  TemplatePickerActions,
  OrderControls,
  SettingsEmpty,
} from "./shared";

type ModelBinding = {
  value: string;
  label: string;
};

type AiAssistantSectionProps = {
  // Assistant state
  aiAssistants: AiAssistant[];
  aiAssistantDraft: AiAssistantDraft;
  setAiAssistantDraft: React.Dispatch<React.SetStateAction<AiAssistantDraft>>;
  aiAssistantDraftStatus: string;
  aiAssistantDraftChanged: boolean;

  // Model bindings
  enabledAiModelBindings: ModelBinding[];
  selectedAssistantModelBinding: string;
  aiModelProfiles: AiModelProfile[];
  aiProviders: AiProvider[];
  enabledAiProviderModels: AiProviderModel[];

  // Icon presets
  aiAssistantIconPresets: AiAssistantIconPreset[];

  // Templates
  aiPromptTemplates: AiPromptTemplate[];
  customAiPromptTemplates: CustomAiPromptTemplate[];

  // Sorting state
  aiAssistantSettingsRows: AiAssistant[];
  draggedAiAssistantId: string | null;
  setDraggedAiAssistantId: (id: string | null) => void;
  aiAssistantKeyboardMove: SortableKeyboardMove<AiAssistant> | null;

  // UI settings
  displayLanguage: DisplayLanguage;

  // Utility functions
  assistantIconInputValue: (icon: string, language: DisplayLanguage) => string;
  assistantIconLabel: (icon: string, language: DisplayLanguage) => string;
  assistantModelSummary: (
    assistant: AiAssistant,
    profiles: AiModelProfile[],
    providers: AiProvider[],
    models: AiProviderModel[]
  ) => string;
  previewText: (text: string, maxLength: number) => string;
  isBuiltinSelectionAssistantId: (id: string) => boolean;

  // Actions
  handleAiAssistantFieldKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  handleAiPromptKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  saveAiAssistant: () => Promise<void>;
  applyAiAssistantIconPreset: (preset: AiAssistantIconPreset) => void;
  applyAiPromptTemplate: (template: AiPromptTemplate | CustomAiPromptTemplate) => void;
  saveCurrentAiPromptAsCustomTemplate: () => Promise<void>;
  clearCustomAiPromptTemplates: () => Promise<void>;
  restoreAiPromptDefault: () => void;
  editAiAssistant: (assistant: AiAssistant) => void;
  deleteAiAssistant: (id: string) => Promise<void>;
  newAiAssistantDraft: () => void;
  moveAiAssistant: (assistantId: string, move: NavMove) => void;
  handleAiAssistantPointerDown: (event: React.PointerEvent<HTMLElement>, assistantId: string) => void;
  handleAiAssistantPointerEnter: (targetId: string) => void;
  handleAiAssistantSortKeyDown: (event: React.KeyboardEvent<HTMLElement>, assistantId: string) => void;
  setActiveAiSettingsTab: (tab: "providers" | "assistants") => void;
  focusSettingsTarget: (target: string) => void;
};

export function AiAssistantSection({
  aiAssistants,
  aiAssistantDraft,
  setAiAssistantDraft,
  aiAssistantDraftStatus,
  aiAssistantDraftChanged,
  enabledAiModelBindings,
  selectedAssistantModelBinding,
  aiModelProfiles,
  aiProviders,
  enabledAiProviderModels,
  aiAssistantIconPresets,
  aiPromptTemplates,
  customAiPromptTemplates,
  aiAssistantSettingsRows,
  draggedAiAssistantId,
  setDraggedAiAssistantId,
  aiAssistantKeyboardMove,
  displayLanguage,
  assistantIconInputValue,
  assistantIconLabel,
  assistantModelSummary,
  previewText,
  isBuiltinSelectionAssistantId,
  handleAiAssistantFieldKeyDown,
  handleAiPromptKeyDown,
  saveAiAssistant,
  applyAiAssistantIconPreset,
  applyAiPromptTemplate,
  saveCurrentAiPromptAsCustomTemplate,
  clearCustomAiPromptTemplates,
  restoreAiPromptDefault,
  editAiAssistant,
  deleteAiAssistant,
  newAiAssistantDraft,
  moveAiAssistant,
  handleAiAssistantPointerDown,
  handleAiAssistantPointerEnter,
  handleAiAssistantSortKeyDown,
  setActiveAiSettingsTab,
  focusSettingsTarget,
}: AiAssistantSectionProps) {
  return (
    <>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>助手</strong>
          <small>聊天助手定义；划词显示请到"划词"页设置</small>
        </div>
        {enabledAiModelBindings.length === 0 ? (
          <SettingsEmpty
            title="还没有可绑定模型"
            detail="先在供应商模型里保存供应商并启用至少一个模型。"
            actions={[
              {
                id: "goProviders",
                label: "去供应商模型",
                onClick: () => {
                  setActiveAiSettingsTab("providers");
                  focusSettingsTarget("aiBaseUrl");
                },
              },
            ]}
          />
        ) : null}
        {aiAssistantDraft.id ? (
          <div className="aiEditorForm">
            <div className="aiConfigLine">
              <input
                data-settings-focus="aiAssistantName"
                aria-label="助手名称"
                value={aiAssistantDraft.name}
                onChange={(event) =>
                  setAiAssistantDraft((current) => ({ ...current, name: event.target.value }))
                }
                onKeyDown={handleAiAssistantFieldKeyDown}
                placeholder="助手名称"
              />
              <input
                aria-label="助手图标"
                value={assistantIconInputValue(aiAssistantDraft.icon, displayLanguage)}
                onChange={(event) =>
                  setAiAssistantDraft((current) => ({ ...current, icon: event.target.value }))
                }
                onKeyDown={handleAiAssistantFieldKeyDown}
                placeholder="自定义短串"
              />
              <select
                aria-label="绑定模型"
                value={selectedAssistantModelBinding}
                onChange={(event) =>
                  setAiAssistantDraft((current) => ({
                    ...current,
                    modelProfileId: event.target.value,
                  }))
                }
                disabled={enabledAiModelBindings.length === 0}
              >
                {enabledAiModelBindings.map((binding) => (
                  <option key={binding.value} value={binding.value}>
                    {binding.label}
                  </option>
                ))}
              </select>
              <button type="button" onClick={saveAiAssistant}>
                保存助手
              </button>
            </div>
            <div className="templatePicker compact" aria-label="助手图标预设">
              <span>图标</span>
              {aiAssistantIconPresets.map((preset) => (
                <button
                  type="button"
                  key={preset.id}
                  onClick={() => applyAiAssistantIconPreset(preset)}
                >
                  {assistantIconLabel(preset.id, displayLanguage)}
                </button>
              ))}
            </div>
            <div className="aiConfigLine aiAssistantMetaLine">
              <input
                aria-label="助手描述"
                value={aiAssistantDraft.description}
                onChange={(event) =>
                  setAiAssistantDraft((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                onKeyDown={handleAiAssistantFieldKeyDown}
                placeholder="助手描述"
              />
              <label className="aiStreamToggle">
                <input
                  type="checkbox"
                  checked={aiAssistantDraft.enabled}
                  onChange={(event) =>
                    setAiAssistantDraft((current) => ({
                      ...current,
                      enabled: event.target.checked,
                    }))
                  }
                />
                <span>启用助手</span>
              </label>
            </div>
            {aiAssistantDraftStatus ? (
              <small
                className={
                  aiAssistantDraftChanged
                    ? "settingsHint draftStatus dirty"
                    : "settingsHint draftStatus"
                }
              >
                {aiAssistantDraftStatus}
              </small>
            ) : null}
            <textarea
              className="aiPromptInput"
              data-settings-focus="aiPrompt"
              aria-label="助手系统提示词"
              value={aiAssistantDraft.systemPrompt}
              onChange={(event) =>
                setAiAssistantDraft((current) => ({
                  ...current,
                  systemPrompt: event.target.value,
                }))
              }
              onKeyDown={handleAiPromptKeyDown}
              placeholder="系统提示词"
            />
            <TemplatePickerActions
              label="模板"
              ariaLabel="提示词模板"
              recentKey="aiPromptTemplates"
              visibleCount={3}
              actions={[
                ...aiPromptTemplates.map((template) => ({
                  id: template.id,
                  label: template.label,
                  onClick: () => applyAiPromptTemplate(template),
                })),
                {
                  id: "custom:saveCurrent",
                  label: "保存当前",
                  title: "把当前提示词保存为自定义模板",
                  className: "secondaryButton",
                  group: "custom" as const,
                  remember: false,
                  onClick: saveCurrentAiPromptAsCustomTemplate,
                },
                ...customAiPromptTemplates.map((template) => ({
                  id: `custom:${template.id}`,
                  label: template.label,
                  title: previewText(template.prompt, 80),
                  group: "custom" as const,
                  onClick: () => applyAiPromptTemplate(template),
                })),
                {
                  id: "custom:clear",
                  label: "清空自定义",
                  title: "删除所有自定义提示词模板",
                  className: "dangerButton",
                  group: "custom" as const,
                  remember: false,
                  disabled: customAiPromptTemplates.length === 0,
                  onClick: clearCustomAiPromptTemplates,
                },
                {
                  id: "restoreDefault",
                  label: "恢复默认",
                  className: "secondaryButton",
                  pinned: true,
                  onClick: restoreAiPromptDefault,
                },
              ]}
            />
          </div>
        ) : null}
        <div className="aiSettingsList">
          {aiAssistantSettingsRows.map((assistant, index) => {
            const isFirst = index === 0;
            const isLast = index === aiAssistantSettingsRows.length - 1;
            const isKeyboardMoving = aiAssistantKeyboardMove?.id === assistant.id;
            return (
              <div
                className={[
                  "aiSettingsItem assistantItem sortableSettingsItem",
                  draggedAiAssistantId === assistant.id ? "dragging" : "",
                  isKeyboardMoving ? "keyboardMoving" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                key={assistant.id}
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) {
                    return;
                  }
                  handleAiAssistantSortKeyDown(event, assistant.id);
                }}
                onPointerEnter={() => handleAiAssistantPointerEnter(assistant.id)}
                onPointerUp={() => setDraggedAiAssistantId(null)}
              >
                <span
                  className="selectionActionHandle sortableHandle"
                  role="button"
                  tabIndex={0}
                  aria-label={`${assistant.name} 排序手柄`}
                  aria-pressed={isKeyboardMoving}
                  onPointerDown={(event) =>
                    handleAiAssistantPointerDown(event, assistant.id)
                  }
                  onKeyDown={(event) =>
                    handleAiAssistantSortKeyDown(event, assistant.id)
                  }
                >
                  <span />
                  <span />
                  <span />
                </span>
                <span>
                  <strong>
                    {assistantIconLabel(assistant.icon, displayLanguage)}{" "}
                    {assistant.name}
                  </strong>
                  <small>
                    {assistant.description || "无描述"} ·{" "}
                    {assistantModelSummary(
                      assistant,
                      aiModelProfiles,
                      aiProviders,
                      enabledAiProviderModels,
                    )}
                  </small>
                </span>
                <OrderControls
                  label={assistant.name}
                  isFirst={isFirst}
                  isLast={isLast}
                  onMove={(move) => moveAiAssistant(assistant.id, move)}
                />
                <button type="button" onClick={() => editAiAssistant(assistant)}>
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => deleteAiAssistant(assistant.id)}
                  disabled={isBuiltinSelectionAssistantId(assistant.id)}
                >
                  删除
                </button>
              </div>
            );
          })}
          <button className="sourceToggle" type="button" onClick={newAiAssistantDraft}>
            新建助手
          </button>
        </div>
      </div>
    </>
  );
}
