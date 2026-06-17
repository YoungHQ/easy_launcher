import { useMemo } from "react";
import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  ActionNoticeAction,
  CarryInSnapshot,
  ErrorScope,
  ExclusionRule,
  ExclusionRuleDraft,
  SearchResult,
} from "../types";
import { exclusionRuleToDraft } from "../utils/converters";
import { exclusionRuleDraftEqual } from "../utils/equality";
import { pathPatternWithWindowsWildcard } from "../utils/pathUtils";
import { carryInForPathInput } from "../utils/pathInputUtils";

type UseExclusionRuleActionsOptions = {
  query: string;
  exclusionRules: ExclusionRule[];
  exclusionRuleDraft: ExclusionRuleDraft;
  carryInSnapshot: CarryInSnapshot | null;
  setExclusionRules: Dispatch<SetStateAction<ExclusionRule[]>>;
  setExclusionRuleDraft: Dispatch<SetStateAction<ExclusionRuleDraft>>;
  invokeSearchWithRecents: (searchQuery: string) => Promise<SearchResult[] | null>;
  invokeWithError: <T>(
    scope: ErrorScope,
    errorTitle: string,
    fn: () => Promise<T>,
  ) => Promise<T | null>;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setActionMessage: (message: string) => void;
  setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useExclusionRuleActions({
  query,
  exclusionRules,
  exclusionRuleDraft,
  carryInSnapshot,
  setExclusionRules,
  setExclusionRuleDraft,
  invokeSearchWithRecents,
  invokeWithError,
  setSearchResults,
  setActionMessage,
  setActionMessageWithActions,
  showError,
  clearError,
}: UseExclusionRuleActionsOptions) {
  const exclusionPathCarryIn = useMemo(
    () => carryInForPathInput(carryInSnapshot, ["path", "program"]),
    [carryInSnapshot],
  );
  const editingExclusionRule = exclusionRuleDraft.id
    ? exclusionRules.find((rule) => rule.id === exclusionRuleDraft.id) ?? null
    : null;
  const exclusionRuleDraftHasContent = Boolean(
    exclusionRuleDraft.pattern.trim() || exclusionRuleDraft.matchType !== "id",
  );
  const exclusionRuleDraftChanged = exclusionRuleDraft.id
    ? !editingExclusionRule ||
      !exclusionRuleDraftEqual(exclusionRuleDraft, exclusionRuleToDraft(editingExclusionRule))
    : exclusionRuleDraftHasContent;
  const exclusionRuleDraftStatus = exclusionRuleDraft.id
    ? exclusionRuleDraftChanged
      ? "已修改，Enter 保存，Esc/更多可放弃"
      : "正在编辑，尚未修改"
    : exclusionRuleDraftHasContent
      ? "未保存，Enter 保存，Esc 放弃"
      : "";

  function resetExclusionRuleDraft(message?: string) {
    setExclusionRuleDraft({ matchType: "id", pattern: "" });
    if (message) {
      setActionMessage(message);
    }
  }

  function applyExclusionRuleDraftWithUndo(nextDraft: ExclusionRuleDraft, message: string) {
    const previousDraft = exclusionRuleDraft;
    setExclusionRuleDraft(nextDraft);
    if (exclusionRuleDraftEqual(previousDraft, nextDraft)) {
      setActionMessage(message);
      clearError();
      return;
    }

    setActionMessageWithActions(message, [
      {
        id: "restoreExclusionRuleDraft",
        label: "撤销",
        draft: previousDraft,
        expectedDraft: nextDraft,
      },
    ]);
    clearError();
  }

  async function saveExclusionRule() {
    if (!exclusionRuleDraft.pattern.trim()) {
      showError("配置", "排除规则内容不能为空");
      return;
    }

    await invokeWithError("配置", "排除规则保存失败", async () => {
      await invoke<ExclusionRule>("save_exclusion_rule", {
        input: exclusionRuleDraft,
      });
      const loadedExclusionRules = await invoke<ExclusionRule[]>("list_exclusion_rules");
      const response = await invokeSearchWithRecents(query);
      setExclusionRules(loadedExclusionRules);
      if (response !== null) {
        setSearchResults(response);
      }
      resetExclusionRuleDraft();
      setActionMessage("排除规则已保存");
      clearError();
    });
  }

  function editExclusionRule(rule: ExclusionRule) {
    applyExclusionRuleDraftWithUndo(
      exclusionRuleToDraft(rule),
      `正在编辑排除规则：${rule.pattern}`,
    );
  }

  async function deleteExclusionRule(rule: ExclusionRule) {
    if (!window.confirm(`删除隐藏规则？\n\n${rule.pattern}\n\n删除后匹配的结果会重新出现在搜索中。`)) {
      return;
    }

    await invokeWithError("配置", `排除规则删除失败：${rule.pattern}`, async () => {
      await invoke("delete_exclusion_rule", { id: rule.id });
      const loadedExclusionRules = await invoke<ExclusionRule[]>("list_exclusion_rules");
      const response = await invokeSearchWithRecents(query);
      setExclusionRules(loadedExclusionRules);
      if (response !== null) {
        setSearchResults(response);
      }
      if (exclusionRuleDraft.id === rule.id) {
        resetExclusionRuleDraft();
      }
      setActionMessageWithActions(`已删除排除规则：${rule.pattern}`, [
        {
          id: "undoExclusionRuleDelete",
          label: "撤销",
          rule,
        },
      ]);
      clearError();
    });
  }

  async function chooseExclusionPathPattern() {
    try {
      const selected = await open({
        title: "选择要隐藏的目录",
        multiple: false,
        directory: true,
      });
      if (!selected || Array.isArray(selected)) {
        return;
      }

      applyExclusionRuleDraftWithUndo(
        {
          ...exclusionRuleDraft,
          matchType: exclusionRuleDraft.matchType === "glob" ? "glob" : "prefix",
          pattern: selected,
        },
        "隐藏路径已填入",
      );
    } catch (error) {
      showError("配置", "选择隐藏规则目录失败", error);
    }
  }

  function fillExclusionFromCarryIn() {
    if (!exclusionPathCarryIn.value) {
      showError("配置", exclusionPathCarryIn.disabledReason ?? "当前没有可带入的路径");
      return;
    }

    applyExclusionRuleDraftWithUndo(
      {
        ...exclusionRuleDraft,
        matchType: exclusionRuleDraft.matchType === "glob" ? "glob" : "prefix",
        pattern: exclusionPathCarryIn.value ?? "",
      },
      `隐藏路径已带入：${exclusionPathCarryIn.label}`,
    );
  }

  function appendExclusionWildcard() {
    const pattern = exclusionRuleDraft.pattern.trim();
    if (!pattern) {
      showError("配置", "请先填入路径");
      return;
    }

    const nextPattern = pathPatternWithWindowsWildcard(pattern);
    applyExclusionRuleDraftWithUndo(
      {
        ...exclusionRuleDraft,
        matchType: "glob",
        pattern: nextPattern,
      },
      "已追加通配符",
    );
  }

  return {
    exclusionPathCarryIn,
    exclusionRuleDraftHasContent,
    exclusionRuleDraftChanged,
    exclusionRuleDraftStatus,
    saveExclusionRule,
    resetExclusionRuleDraft,
    chooseExclusionPathPattern,
    fillExclusionFromCarryIn,
    appendExclusionWildcard,
    editExclusionRule,
    deleteExclusionRule,
  };
}
