import React from "react";
import type { WebSearchTemplate, WebSearchTemplateDraft, WebSearchUrlTemplateCandidate } from "../../types/settings";
import type { ConflictSource, ConflictBadgeItem } from "../../types/common";

type TemplatePickerActionsProps = {
  label: string;
  ariaLabel: string;
  recentKey: string;
  visibleCount: number;
  actions: Array<{
    id: string;
    label: string;
    title?: string;
    className?: string;
    pinned?: boolean;
    group?: "custom";
    remember?: boolean;
    disabled?: boolean;
    onClick: () => void;
  }>;
};

type SettingsActionGroupProps = {
  ariaLabel: string;
  visibleCount: number;
  actions: Array<{
    id: string;
    label: string;
    className?: string;
    disabled?: boolean;
    onClick: () => void;
  }>;
};

type ConflictBadgeProps = {
  items: ConflictBadgeItem[];
};

type SettingsEmptyProps = {
  title: string;
  detail: string;
  actions: Array<{
    id: string;
    label: string;
    onClick: () => void;
  }>;
};

type WebSearchSectionProps = {
  // Components from App.tsx
  TemplatePickerActions: React.ComponentType<TemplatePickerActionsProps>;
  SettingsActionGroup: React.ComponentType<SettingsActionGroupProps>;
  ConflictBadge: React.ComponentType<ConflictBadgeProps>;
  SettingsEmpty: React.ComponentType<SettingsEmptyProps>;

  // Web search templates
  webSearchTemplates: WebSearchTemplate[];
  webSearchTemplatePresets: Array<{ id: string; label: string; keyword: string; name: string; urlTemplate: string }>;
  applyWebSearchTemplatePreset: (preset: any) => void;
  restoreDefaultWebSearchTemplate: () => void;
  startCustomWebSearchTemplateFromPicker: () => void;
  manageCustomWebSearchTemplatesFromPicker: () => void;
  editWebSearchTemplate: (template: WebSearchTemplate) => void;
  createWebSearchTemplateFromClipboardUrl: () => void;

  // URL candidates
  webSearchUrlCandidates: WebSearchUrlTemplateCandidate[];
  applyWebSearchUrlCandidate: (candidate: WebSearchUrlTemplateCandidate) => void;
  previewText: (text: string, maxLength: number) => string;

  // Template draft
  webSearchTemplateDraft: WebSearchTemplateDraft;
  setWebSearchTemplateDraft: React.Dispatch<React.SetStateAction<WebSearchTemplateDraft>>;
  handleWebSearchTemplateKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  webSearchKeywordHasBlockingConflict: boolean;
  saveWebSearchTemplate: () => void;
  resetWebSearchTemplateDraft: (message: string) => void;
  webSearchKeywordConflicts: ConflictSource[];
  conflictBadgeItems: (sources: ConflictSource[]) => ConflictBadgeItem[];
  webSearchTemplateDraftStatus: string | null;
  webSearchTemplateDraftChanged: boolean;
  deleteWebSearchTemplate: (template: WebSearchTemplate) => void;
};

export function WebSearchSection({
  TemplatePickerActions,
  SettingsActionGroup,
  ConflictBadge,
  SettingsEmpty,
  webSearchTemplates,
  webSearchTemplatePresets,
  applyWebSearchTemplatePreset,
  restoreDefaultWebSearchTemplate,
  startCustomWebSearchTemplateFromPicker,
  manageCustomWebSearchTemplatesFromPicker,
  editWebSearchTemplate,
  createWebSearchTemplateFromClipboardUrl,
  webSearchUrlCandidates,
  applyWebSearchUrlCandidate,
  previewText,
  webSearchTemplateDraft,
  setWebSearchTemplateDraft,
  handleWebSearchTemplateKeyDown,
  webSearchKeywordHasBlockingConflict,
  saveWebSearchTemplate,
  resetWebSearchTemplateDraft,
  webSearchKeywordConflicts,
  conflictBadgeItems,
  webSearchTemplateDraftStatus,
  webSearchTemplateDraftChanged,
  deleteWebSearchTemplate,
}: WebSearchSectionProps) {
  return (
    <>
      <div className="settingsHeader" data-settings-focus="webSearchSection">
        <strong>网页搜索模板</strong>
        <small>{webSearchTemplates.length} 个搜索模板</small>
      </div>
      <div className="phrasePane">
        <div className="configGuide">
          <span>
            <strong>示例</strong>
            关键词 <code>gh</code>，模板{" "}
            <code>https://github.com/search?q={"{query}"}</code>。
          </span>
          <span>
            <strong>搜索框用法</strong>
            输入 <code>gh rust tauri</code> 或 <code>gh:rust tauri</code> 会用 gh 模板搜索
            rust tauri。
          </span>
          <span>
            <strong>强制网页模板</strong>
            如果关键词和 app、file、cmd 等内置前缀冲突，可输入 <code>web gh rust</code> 或{" "}
            <code>web:gh rust</code>。
          </span>
          <span>
            <strong>规则</strong>
            关键词不允许重复，只能包含字母、数字、<code>-</code> 或 <code>_</code>；URL 必须以
            http/https 开头并包含 <code>{"{query}"}</code>。
          </span>
          <span>
            <strong>导入导出</strong>
            配置导出会包含网页模板；导入时同 ID 覆盖更新，不同 ID 但关键词重复会被拒绝。
          </span>
        </div>
        <TemplatePickerActions
          label="模板"
          ariaLabel="网页搜索模板预设"
          recentKey="webSearchTemplates"
          visibleCount={3}
          actions={[
            ...webSearchTemplatePresets.map((preset) => ({
              id: preset.id,
              label: preset.label,
              onClick: () => applyWebSearchTemplatePreset(preset),
            })),
            {
              id: "restoreDefault",
              label: "恢复默认",
              className: "secondaryButton",
              pinned: true,
              onClick: restoreDefaultWebSearchTemplate,
            },
            {
              id: "custom:new",
              label: "新建自定义",
              title: "清空草稿并聚焦关键词",
              group: "custom" as const,
              remember: false,
              onClick: startCustomWebSearchTemplateFromPicker,
            },
            {
              id: "custom:manage",
              label: "管理自定义",
              title: "打开当前或第一个已保存模板",
              group: "custom" as const,
              remember: false,
              disabled: webSearchTemplates.length === 0,
              onClick: manageCustomWebSearchTemplatesFromPicker,
            },
            ...webSearchTemplates.map((template) => ({
              id: `custom:${template.id}`,
              label: template.name,
              title: `${template.keyword} · ${template.urlTemplate}`,
              group: "custom" as const,
              onClick: () => editWebSearchTemplate(template),
            })),
            {
              id: "fromSearchUrl",
              label: "从搜索 URL",
              className: "secondaryButton",
              title: "仅在点击时读取剪贴板",
              pinned: true,
              onClick: createWebSearchTemplateFromClipboardUrl,
            },
          ]}
        />
        {webSearchUrlCandidates.length > 0 ? (
          <div className="webTemplateCandidates" aria-label="搜索 URL 参数候选">
            {webSearchUrlCandidates.map((candidate) => (
              <button
                type="button"
                key={candidate.id}
                onClick={() => applyWebSearchUrlCandidate(candidate)}
              >
                <strong>{candidate.paramName}</strong>
                <small>{previewText(candidate.paramValue, 36)}</small>
              </button>
            ))}
          </div>
        ) : null}
        <div className="phraseEditor">
          <input
            data-settings-focus="webSearchKeyword"
            aria-label="网页搜索关键词"
            value={webSearchTemplateDraft.keyword}
            onChange={(event) =>
              setWebSearchTemplateDraft((current) => ({
                ...current,
                keyword: event.target.value,
              }))
            }
            onKeyDown={handleWebSearchTemplateKeyDown}
            placeholder="关键词，例如 gh"
          />
          <input
            data-settings-focus="webSearchName"
            aria-label="网页搜索名称"
            value={webSearchTemplateDraft.name}
            onChange={(event) =>
              setWebSearchTemplateDraft((current) => ({
                ...current,
                name: event.target.value,
              }))
            }
            onKeyDown={handleWebSearchTemplateKeyDown}
            placeholder="模板名称"
          />
          <input
            data-settings-focus="webSearchUrl"
            aria-label="网页搜索模板"
            value={webSearchTemplateDraft.urlTemplate}
            onChange={(event) =>
              setWebSearchTemplateDraft((current) => ({
                ...current,
                urlTemplate: event.target.value,
              }))
            }
            onKeyDown={handleWebSearchTemplateKeyDown}
            placeholder="URL 模板，必须包含 {query}"
          />
          <div className="editorActions">
            <SettingsActionGroup
              ariaLabel="网页模板编辑操作"
              visibleCount={1}
              actions={[
                {
                  id: "saveWebTemplate",
                  label: webSearchTemplateDraft.id ? "更新" : "新增",
                  disabled: webSearchKeywordHasBlockingConflict,
                  onClick: saveWebSearchTemplate,
                },
                ...(webSearchTemplateDraft.id
                  ? [
                      {
                        id: "cancelWebTemplateEdit",
                        label: "取消编辑",
                        className: "secondaryButton",
                        onClick: () => resetWebSearchTemplateDraft("已取消编辑"),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>
        <ConflictBadge items={conflictBadgeItems(webSearchKeywordConflicts)} />
        {webSearchTemplateDraftStatus ? (
          <small
            className={
              webSearchTemplateDraftChanged
                ? "settingsHint draftStatus dirty"
                : "settingsHint draftStatus"
            }
          >
            {webSearchTemplateDraftStatus}
          </small>
        ) : null}

        {webSearchTemplates.length > 0 ? (
          <div className="phraseList">
            {webSearchTemplates.map((template) => (
              <div
                className={
                  webSearchTemplateDraft.id === template.id
                    ? "phraseItem editing"
                    : "phraseItem"
                }
                key={template.id}
              >
                <span>
                  <strong>{template.name}</strong>
                  <small>
                    {template.keyword} · {template.urlTemplate}
                  </small>
                </span>
                <button type="button" onClick={() => editWebSearchTemplate(template)}>
                  编辑
                </button>
                <button
                  type="button"
                  className="dangerButton"
                  onClick={() => deleteWebSearchTemplate(template)}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        ) : (
          <SettingsEmpty
            title="暂无网页搜索模板"
            detail="先套用内置模板，或从浏览器搜索 URL 生成。"
            actions={[
              {
                id: "bing",
                label: "套用 Bing",
                onClick: () => applyWebSearchTemplatePreset(webSearchTemplatePresets[0]),
              },
              {
                id: "fromUrl",
                label: "从搜索 URL",
                onClick: createWebSearchTemplateFromClipboardUrl,
              },
            ]}
          />
        )}
      </div>
    </>
  );
}
