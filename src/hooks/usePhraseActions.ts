import type { Dispatch, KeyboardEvent as ReactKeyboardEvent, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  ActionNoticeAction,
  ErrorScope,
  Phrase,
  PhraseDraft,
  SearchResult,
} from "../types";
import { phraseTitleConflictSources } from "../utils/conflictUtils";
import { phraseToDraft } from "../utils/converters";
import { phraseDraftEqual } from "../utils/equality";
import { phraseInputFromText } from "../utils/phraseUtils";

type SavePhraseInputOptions = {
  successMessage?: string;
  clearDraft?: boolean;
  showSettingsAction?: boolean;
  showUndo?: boolean;
};

type UsePhraseActionsOptions = {
  query: string;
  phrases: Phrase[];
  phraseDraft: PhraseDraft;
  setPhrases: Dispatch<SetStateAction<Phrase[]>>;
  setPhraseDraft: Dispatch<SetStateAction<PhraseDraft>>;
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

export function usePhraseActions({
  query,
  phrases,
  phraseDraft,
  setPhrases,
  setPhraseDraft,
  invokeSearchWithRecents,
  invokeWithError,
  setSearchResults,
  setActionMessage,
  setActionMessageWithActions,
  showError,
  clearError,
}: UsePhraseActionsOptions) {
  const phraseTitleConflicts = phraseTitleConflictSources(phraseDraft, phrases);
  const phraseTitleHasBlockingConflict = phraseTitleConflicts.some(
    (conflict) => conflict.blocking,
  );
  const editingPhrase = phraseDraft.id
    ? phrases.find((phrase) => phrase.id === phraseDraft.id) ?? null
    : null;
  const phraseDraftHasContent = Boolean(phraseDraft.title.trim() || phraseDraft.text.trim());
  const phraseDraftChanged = phraseDraft.id
    ? !editingPhrase || !phraseDraftEqual(phraseDraft, phraseToDraft(editingPhrase))
    : phraseDraftHasContent;
  const phraseDraftStatus = phraseDraft.id
    ? phraseDraftChanged
      ? "已修改，Ctrl+Enter 保存，Esc 放弃"
      : "正在编辑，尚未修改"
    : phraseDraftHasContent
      ? "未保存，Ctrl+Enter 保存，Esc 放弃"
      : "";

  function resetPhraseDraft(message?: string) {
    setPhraseDraft({ title: "", text: "" });
    if (message) {
      setActionMessage(message);
    }
  }

  function applyPhraseDraftWithUndo(nextDraft: PhraseDraft, message: string) {
    const previousDraft = phraseDraft;
    setPhraseDraft(nextDraft);
    if (phraseDraftEqual(previousDraft, nextDraft)) {
      setActionMessage(message);
      clearError();
      return;
    }

    setActionMessageWithActions(message, [
      {
        id: "restorePhraseDraft",
        label: "撤销",
        draft: previousDraft,
        expectedDraft: nextDraft,
      },
    ]);
    clearError();
  }

  async function savePhraseInput(
    input: PhraseDraft,
    options: SavePhraseInputOptions = {},
  ) {
    if (!input.title.trim() || !input.text.trim()) {
      showError("配置", "快捷短语标题和内容不能为空");
      return null;
    }

    const blockingConflict = phraseTitleConflictSources(input, phrases, {
      includeEmpty: true,
    }).find((conflict) => conflict.blocking);
    if (blockingConflict) {
      showError("配置", blockingConflict.message);
      return null;
    }

    return await invokeWithError("配置", "快捷短语保存失败", async () => {
      const previousPhrases = options.showUndo ? await invoke<Phrase[]>("list_phrases") : phrases;
      const savedPhrase = await invoke<Phrase>("save_phrase", {
        input,
      });
      const previousPhrase = previousPhrases.find((phrase) => phrase.id === savedPhrase.id) ?? null;
      const loadedPhrases = await invoke<Phrase[]>("list_phrases");
      const response = await invokeSearchWithRecents(query);
      setPhrases(loadedPhrases);
      if (response !== null) {
        setSearchResults(response);
      }
      if (options.clearDraft) {
        setPhraseDraft({ title: "", text: "" });
      }
      const message = options.successMessage ?? `快捷短语已保存：${savedPhrase.title}`;
      const actions: ActionNoticeAction[] = [];
      if (options.showSettingsAction) {
        actions.push({
          id: "openSettings",
          label: "查看设置",
          section: "phrases",
          focusId: "phraseTitle",
        });
      }
      if (options.showUndo) {
        actions.push({
          id: "undoPhrase",
          label: "撤销",
          phraseId: savedPhrase.id,
          phraseTitle: savedPhrase.title,
          previousPhrase,
          expectedPhrase: savedPhrase,
        });
      }
      if (actions.length > 0) {
        setActionMessageWithActions(message, actions);
      } else {
        setActionMessage(message);
      }
      clearError();
      return savedPhrase;
    });
  }

  async function savePhrase() {
    await savePhraseInput(phraseDraft, {
      clearDraft: true,
      successMessage: phraseDraft.id
        ? `快捷短语已更新：${phraseDraft.title.trim()}`
        : `快捷短语已新增：${phraseDraft.title.trim()}`,
    });
  }

  async function createPhraseFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showError("配置", "剪贴板没有可用文本");
        return;
      }
      const input = phraseInputFromText(text, phrases);
      await savePhraseInput(input, {
        clearDraft: false,
        showSettingsAction: true,
        showUndo: true,
        successMessage: `已从剪贴板创建短语：${input.title}`,
      });
    } catch (error) {
      showError("配置", "剪贴板读取失败", error);
    }
  }

  function handlePhraseEditorKeyDown(
    event: ReactKeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void savePhrase();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      if (phraseDraft.id || phraseDraft.title.trim() || phraseDraft.text.trim()) {
        resetPhraseDraft(phraseDraft.id ? "已取消编辑" : "已放弃短语草稿");
      }
    }
  }

  async function saveTextAsPhrase(text: string, titleSeed?: string) {
    if (!text.trim()) {
      showError("配置", "没有可保存的短语内容");
      return;
    }
    const input = phraseInputFromText(text, phrases, titleSeed);
    await savePhraseInput(input, {
      showSettingsAction: true,
      showUndo: true,
      successMessage: `已保存为短语：${input.title}`,
    });
  }

  function editPhrase(phrase: Phrase) {
    applyPhraseDraftWithUndo(phraseToDraft(phrase), `正在编辑：${phrase.title}`);
  }

  async function deletePhrase(phrase: Phrase) {
    await invokeWithError("配置", `快捷短语删除失败：${phrase.title}`, async () => {
      await invoke("delete_phrase", { id: phrase.id });
      const loadedPhrases = await invoke<Phrase[]>("list_phrases");
      const response = await invokeSearchWithRecents(query);
      setPhrases(loadedPhrases);
      if (response !== null) {
        setSearchResults(response);
      }
      if (phraseDraft.id === phrase.id) {
        setPhraseDraft({ title: "", text: "" });
      }
      setActionMessageWithActions(`已删除：${phrase.title}`, [
        {
          id: "undoPhraseDelete",
          label: "撤销",
          phrase,
        },
      ]);
      clearError();
    });
  }

  return {
    phraseTitleConflicts,
    phraseTitleHasBlockingConflict,
    phraseDraftStatus,
    phraseDraftChanged,
    savePhraseInput,
    savePhrase,
    createPhraseFromClipboard,
    handlePhraseEditorKeyDown,
    saveTextAsPhrase,
    editPhrase,
    deletePhrase,
    resetPhraseDraft,
  };
}
