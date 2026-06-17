import React from "react";
import type { Phrase, PhraseDraft } from "../../types/settings";
import type { ConflictSource, ConflictBadgeItem } from "../../types/common";

type SettingsActionGroupProps = {
  ariaLabel: string;
  visibleCount: number;
  actions: Array<{
    id: string;
    label: string;
    title?: string;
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

type PhrasesSectionProps = {
  // Components
  SettingsActionGroup: React.ComponentType<SettingsActionGroupProps>;
  ConflictBadge: React.ComponentType<ConflictBadgeProps>;
  SettingsEmpty: React.ComponentType<SettingsEmptyProps>;

  // Phrases data & handlers
  phrases: Phrase[];
  phraseDraft: PhraseDraft;
  setPhraseDraft: React.Dispatch<React.SetStateAction<PhraseDraft>>;
  handlePhraseEditorKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  phraseTitleHasBlockingConflict: boolean;
  savePhrase: () => void;
  createPhraseFromClipboard: () => void;
  resetPhraseDraft: (message: string) => void;
  conflictBadgeItems: (sources: ConflictSource[]) => ConflictBadgeItem[];
  phraseTitleConflicts: ConflictSource[];
  phraseDraftStatus: string | null;
  phraseDraftChanged: boolean;
  editPhrase: (phrase: Phrase) => void;
  deletePhrase: (phrase: Phrase) => void;
  focusSettingsTarget: (target: string) => void;
};

export function PhrasesSection({
  SettingsActionGroup,
  ConflictBadge,
  SettingsEmpty,
  phrases,
  phraseDraft,
  setPhraseDraft,
  handlePhraseEditorKeyDown,
  phraseTitleHasBlockingConflict,
  savePhrase,
  createPhraseFromClipboard,
  resetPhraseDraft,
  conflictBadgeItems,
  phraseTitleConflicts,
  phraseDraftStatus,
  phraseDraftChanged,
  editPhrase,
  deletePhrase,
  focusSettingsTarget,
}: PhrasesSectionProps) {
  return (
    <>
      <div className="settingsHeader" data-settings-focus="phrasesSection">
        <strong>快捷短语</strong>
        <small>{phrases.length} 条常用文本</small>
      </div>
      <div className="phrasePane">
        <div className="configGuide">
          <span>
            <strong>示例</strong>
            标题可填 <code>邮箱签名</code>，内容可填需要一键复制的常用文本。
          </span>
          <span>
            <strong>规则</strong>
            标题不允许重复；内容最多 4000 个字符。
          </span>
          <span>
            <strong>导入导出</strong>
            配置导出会包含快捷短语；导入时同 ID 覆盖更新，不同 ID 但标题重复会被拒绝。
          </span>
        </div>
        <div className="phraseEditor">
          <input
            data-settings-focus="phraseTitle"
            aria-label="快捷短语标题"
            value={phraseDraft.title}
            onChange={(event) =>
              setPhraseDraft((current) => ({ ...current, title: event.target.value }))
            }
            onKeyDown={handlePhraseEditorKeyDown}
            placeholder="短语标题"
          />
          <textarea
            data-settings-focus="phraseText"
            aria-label="快捷短语内容"
            value={phraseDraft.text}
            onChange={(event) =>
              setPhraseDraft((current) => ({ ...current, text: event.target.value }))
            }
            onKeyDown={handlePhraseEditorKeyDown}
            placeholder="常用文本内容"
            rows={3}
          />
          <div className="editorActions">
            <SettingsActionGroup
              ariaLabel="短语编辑操作"
              visibleCount={2}
              actions={[
                {
                  id: "savePhrase",
                  label: phraseDraft.id ? "更新" : "新增",
                  disabled: phraseTitleHasBlockingConflict,
                  onClick: savePhrase,
                },
                {
                  id: "createFromClipboard",
                  label: "从剪贴板创建",
                  title: "仅在点击时读取剪贴板",
                  className: "secondaryButton",
                  onClick: createPhraseFromClipboard,
                },
                ...(phraseDraft.id
                  ? [
                      {
                        id: "cancelPhraseEdit",
                        label: "取消编辑",
                        className: "secondaryButton",
                        onClick: () => resetPhraseDraft("已取消编辑"),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>
        <ConflictBadge items={conflictBadgeItems(phraseTitleConflicts)} />
        {phraseDraftStatus ? (
          <small
            className={
              phraseDraftChanged
                ? "settingsHint draftStatus dirty"
                : "settingsHint draftStatus"
            }
          >
            {phraseDraftStatus}
          </small>
        ) : null}

        {phrases.length > 0 ? (
          <div className="phraseList">
            {phrases.map((phrase) => (
              <div
                className={
                  phraseDraft.id === phrase.id ? "phraseItem editing" : "phraseItem"
                }
                key={phrase.id}
              >
                <span>
                  <strong>{phrase.title}</strong>
                  <small>{phrase.text}</small>
                </span>
                <button type="button" onClick={() => editPhrase(phrase)}>
                  编辑
                </button>
                <button
                  type="button"
                  className="dangerButton"
                  onClick={() => deletePhrase(phrase)}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        ) : (
          <SettingsEmpty
            title="暂无快捷短语"
            detail="可以从剪贴板创建，也可以手动输入标题和内容。"
            actions={[
              {
                id: "clipboard",
                label: "从剪贴板创建",
                onClick: createPhraseFromClipboard,
              },
              {
                id: "manual",
                label: "手动添加",
                onClick: () => focusSettingsTarget("phraseTitle"),
              },
            ]}
          />
        )}
      </div>
    </>
  );
}
