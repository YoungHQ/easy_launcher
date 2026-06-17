import React from "react";
import type { ExclusionRule, ExclusionRuleDraft, ExclusionMatchType, StoredExclusionMatchType } from "../../types/settings";
import type { PathInputCarryIn } from "../../types/common";

type SegmentedControlProps<T> = {
  ariaLabel: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
};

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

type SettingsEmptyProps = {
  title: string;
  detail: string;
  actions: Array<{
    id: string;
    label: string;
    onClick: () => void;
  }>;
};

type ExclusionsSectionProps = {
  // Components
  SegmentedControl: React.ComponentType<SegmentedControlProps<ExclusionMatchType>>;
  SettingsActionGroup: React.ComponentType<SettingsActionGroupProps>;
  SettingsEmpty: React.ComponentType<SettingsEmptyProps>;

  // Exclusion rules
  exclusionRules: ExclusionRule[];
  exclusionRuleDraft: ExclusionRuleDraft;
  setExclusionRuleDraft: React.Dispatch<React.SetStateAction<ExclusionRuleDraft>>;
  exclusionRuleDraftHasContent: boolean;
  saveExclusionRule: () => void;
  resetExclusionRuleDraft: (message: string) => void;
  exclusionRuleDraftStatus: string | null;
  exclusionRuleDraftChanged: boolean;
  chooseExclusionPathPattern: () => void;
  exclusionPathCarryIn: PathInputCarryIn;
  fillExclusionFromCarryIn: () => void;
  appendExclusionWildcard: () => void;
  editExclusionRule: (rule: ExclusionRule) => void;
  deleteExclusionRule: (rule: ExclusionRule) => void;
  exclusionMatchTypeLabel: (matchType: ExclusionMatchType) => string;
  normalizeExclusionMatchType: (matchType: StoredExclusionMatchType, pattern: string) => ExclusionMatchType;
  focusSettingsTarget: (target: string) => void;
};

export function ExclusionsSection({
  SegmentedControl,
  SettingsActionGroup,
  SettingsEmpty,
  exclusionRules,
  exclusionRuleDraft,
  setExclusionRuleDraft,
  exclusionRuleDraftHasContent,
  saveExclusionRule,
  resetExclusionRuleDraft,
  exclusionRuleDraftStatus,
  exclusionRuleDraftChanged,
  chooseExclusionPathPattern,
  exclusionPathCarryIn,
  fillExclusionFromCarryIn,
  appendExclusionWildcard,
  editExclusionRule,
  deleteExclusionRule,
  exclusionMatchTypeLabel,
  normalizeExclusionMatchType,
  focusSettingsTarget,
}: ExclusionsSectionProps) {
  return (
    <>
      <div className="settingsHeader">
        <strong>隐藏规则</strong>
        <small>{exclusionRules.length} 条排除规则</small>
      </div>
      <div className="exclusionPane">
        <div className="exclusionGuide">
          <span>
            <strong>结果 ID</strong>
            精确隐藏单个结果，适合应用、命令或固定文件项。
          </span>
          <span>
            <strong>路径前缀</strong>
            隐藏某个目录下的结果，例如 <code>C:\Temp</code>。
          </span>
          <span>
            <strong>Glob</strong>
            使用 <code>*</code> 或 <code>?</code> 匹配路径，例如 <code>C:\Temp\*</code>。
          </span>
          <span>
            <strong>恢复显示</strong>
            删除对应规则后，匹配结果会重新参与搜索。
          </span>
        </div>
        <div className="exclusionEditor">
          <SegmentedControl
            ariaLabel="排除规则类型"
            value={exclusionRuleDraft.matchType}
            options={[
              { value: "id", label: "结果 ID" },
              { value: "prefix", label: "路径前缀" },
              { value: "glob", label: "Glob" },
            ]}
            onChange={(matchType) =>
              setExclusionRuleDraft((current) => ({
                ...current,
                matchType,
              }))
            }
          />
          <input
            data-settings-focus="exclusionPattern"
            aria-label="排除规则内容"
            value={exclusionRuleDraft.pattern}
            onChange={(event) =>
              setExclusionRuleDraft((current) => ({
                ...current,
                pattern: event.target.value,
              }))
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void saveExclusionRule();
                return;
              }

              if (event.key === "Escape") {
                event.preventDefault();
                if (exclusionRuleDraft.id || exclusionRuleDraftHasContent) {
                  resetExclusionRuleDraft(
                    exclusionRuleDraft.id ? "已取消编辑" : "已放弃隐藏规则草稿",
                  );
                }
              }
            }}
            placeholder={
              exclusionRuleDraft.matchType === "id"
                ? "例如 app:notepad"
                : exclusionRuleDraft.matchType === "prefix"
                  ? "例如 C:\\Temp"
                  : "例如 C:\\Temp\\*"
            }
          />
          <div className="editorActions">
            <SettingsActionGroup
              ariaLabel="隐藏规则操作"
              visibleCount={
                exclusionRuleDraft.matchType === "prefix" ||
                exclusionRuleDraft.matchType === "glob"
                  ? 2
                  : 1
              }
              actions={[
                {
                  id: "saveRule",
                  label: exclusionRuleDraft.id ? "更新" : "新增",
                  onClick: saveExclusionRule,
                },
                ...(exclusionRuleDraft.matchType === "prefix" ||
                exclusionRuleDraft.matchType === "glob"
                  ? [
                      {
                        id: "chooseDirectory",
                        label: "选择目录",
                        title: "选择一个目录作为隐藏规则",
                        className: "secondaryButton",
                        onClick: chooseExclusionPathPattern,
                      },
                      {
                        id: "carryInResult",
                        label: "带入当前结果",
                        title: exclusionPathCarryIn.value
                          ? exclusionPathCarryIn.detail
                          : exclusionPathCarryIn.disabledReason,
                        className: "secondaryButton",
                        disabled: !exclusionPathCarryIn.value,
                        onClick: fillExclusionFromCarryIn,
                      },
                      ...(exclusionRuleDraft.matchType === "glob"
                        ? [
                            {
                              id: "appendWildcard",
                              label: "追加 \\*",
                              title: "在当前路径后追加通配符",
                              className: "secondaryButton",
                              onClick: appendExclusionWildcard,
                            },
                          ]
                        : []),
                    ]
                  : []),
                ...(exclusionRuleDraft.id
                  ? [
                      {
                        id: "cancelEdit",
                        label: "取消编辑",
                        className: "secondaryButton",
                        onClick: () => resetExclusionRuleDraft("已取消编辑"),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>
        {exclusionRuleDraftStatus ? (
          <small
            className={
              exclusionRuleDraftChanged
                ? "settingsHint draftStatus dirty"
                : "settingsHint draftStatus"
            }
          >
            {exclusionRuleDraftStatus}
          </small>
        ) : null}

        {exclusionRules.length > 0 ? (
          <div className="exclusionList">
            {exclusionRules.map((rule) => (
              <div
                className={
                  exclusionRuleDraft.id === rule.id
                    ? "exclusionItem editing"
                    : "exclusionItem"
                }
                key={rule.id}
              >
                <span>
                  <strong>
                    {exclusionMatchTypeLabel(
                      normalizeExclusionMatchType(rule.matchType, rule.pattern),
                    )}
                  </strong>
                  <small>{rule.pattern}</small>
                </span>
                <button type="button" onClick={() => editExclusionRule(rule)}>
                  编辑
                </button>
                <button
                  type="button"
                  className="dangerButton"
                  onClick={() => deleteExclusionRule(rule)}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        ) : (
          <SettingsEmpty
            title="暂无隐藏规则"
            detail="推荐从搜索结果右键隐藏，也可以在这里手动新增。"
            actions={[
              {
                id: "focusRule",
                label: "手动新增",
                onClick: () => focusSettingsTarget("exclusionPattern"),
              },
              {
                id: "chooseDir",
                label: "选择目录",
                onClick: () => {
                  setExclusionRuleDraft((current) => ({
                    ...current,
                    matchType: "prefix",
                  }));
                  void chooseExclusionPathPattern();
                },
              },
            ]}
          />
        )}
      </div>
    </>
  );
}
