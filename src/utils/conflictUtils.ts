import type {
  ConflictBadgeItem,
  ConflictSource,
  ResultAlias,
  WebSearchTemplate,
  WebSearchTemplateDraft,
  CustomCommand,
  CustomCommandDraft,
  Phrase,
  PhraseDraft,
} from "../types";
import { normalizeAliasForConflict, normalizeNameForConflict } from "./normalizers";

const DEFAULT_WEB_SEARCH_URL_TEMPLATE = "https://www.bing.com/search?q={query}";

const reservedAliasKeywords = new Set([
  "enc",
  "dec",
  "pwd",
  "time",
  "tools",
  "todo",
]);

export function toolAliasConflictSources(
  value: string,
  resultAliases: ResultAlias[],
  webSearchTemplates: WebSearchTemplate[],
): ConflictSource[] {
  const conflicts: ConflictSource[] = [];
  const trimmed = value.trim();
  const normalized = normalizeAliasForConflict(trimmed);

  if (!trimmed) {
    conflicts.push({
      id: "empty",
      message: "Alias 不能为空",
      tone: "danger",
      blocking: true,
    });
    return conflicts;
  }

  if (/\s/.test(trimmed)) {
    conflicts.push({
      id: "space",
      message: "Alias 不能包含空格",
      tone: "danger",
      blocking: true,
    });
  }

  if (normalized.length > 64) {
    conflicts.push({
      id: "length",
      message: "Alias 不能超过 64 个字符",
      tone: "danger",
      blocking: true,
    });
  }

  if (reservedAliasKeywords.has(normalized)) {
    conflicts.push({
      id: "reserved",
      message: `Alias 与内置关键词冲突：${normalized}`,
      tone: "danger",
      blocking: true,
    });
  }

  const resultAlias = resultAliases.find((alias) => alias.normalizedAlias === normalized);
  if (resultAlias) {
    conflicts.push({
      id: `result-alias:${resultAlias.normalizedAlias}`,
      message: `Alias 已被结果使用：${resultAlias.alias} -> ${resultAlias.title}`,
      tone: "danger",
      blocking: true,
    });
  }

  const webTemplate = webSearchTemplates.find(
    (template) => template.keyword.trim().toLowerCase() === normalized,
  );
  if (webTemplate) {
    conflicts.push({
      id: `web-template:${webTemplate.id}`,
      message: `Alias 与网页搜索关键词冲突：${webTemplate.keyword} · ${webTemplate.name}`,
      tone: "danger",
      blocking: true,
      target: {
        type: "webTemplate",
        templateId: webTemplate.id,
      },
    });
  }

  return conflicts;
}

export function conflictBadgeItemsFromSources(
  sources: ConflictSource[],
  options: {
    webSearchTemplates: WebSearchTemplate[];
    openToolsAliasSettings: () => void | Promise<void>;
    openWebSearchTemplate: (template: WebSearchTemplate) => void | Promise<void>;
  },
): ConflictBadgeItem[] {
  return sources.map((source) => {
    if (source.target?.type === "toolsAlias") {
      return {
        id: source.id,
        message: source.message,
        tone: source.tone,
        actionLabel: "查看",
        onAction: options.openToolsAliasSettings,
      };
    }

    if (source.target?.type === "webTemplate") {
      const target = source.target;
      const template = options.webSearchTemplates.find((item) => item.id === target.templateId);
      return {
        id: source.id,
        message: source.message,
        tone: source.tone,
        actionLabel: template ? "编辑" : undefined,
        onAction: template ? () => options.openWebSearchTemplate(template) : undefined,
      };
    }

    return {
      id: source.id,
      message: source.message,
      tone: source.tone,
    };
  });
}

export function webSearchKeywordConflictSources(
  draft: WebSearchTemplateDraft,
  resultAliases: ResultAlias[],
  webSearchTemplates: WebSearchTemplate[],
  toolMenuAlias: string,
  options: { includeEmpty?: boolean } = {},
): ConflictSource[] {
  const conflicts: ConflictSource[] = [];
  const keyword = draft.keyword.trim().toLowerCase();
  const draftStarted =
    draft.keyword.trim().length > 0 ||
    draft.name.trim().length > 0 ||
    draft.urlTemplate.trim() !== DEFAULT_WEB_SEARCH_URL_TEMPLATE ||
    Boolean(draft.id);

  if (!draftStarted && !options.includeEmpty) {
    return conflicts;
  }

  if (!keyword) {
    conflicts.push({
      id: "empty",
      message: "网页搜索关键词不能为空",
      tone: "danger",
      blocking: true,
    });
    return conflicts;
  }

  if (
    !Array.from(keyword).every(
      (character) => /[a-z0-9]/.test(character) || character === "-" || character === "_",
    )
  ) {
    conflicts.push({
      id: "invalid",
      message: "关键词只能包含字母、数字、- 或 _",
      tone: "danger",
      blocking: true,
    });
  }

  const duplicateTemplate = webSearchTemplates.find(
    (template) =>
      template.id !== draft.id && template.keyword.trim().toLowerCase() === keyword,
  );
  if (duplicateTemplate) {
    conflicts.push({
      id: `web-template:${duplicateTemplate.id}`,
      message: `关键词已被网页模板使用：${duplicateTemplate.name}`,
      tone: "danger",
      blocking: true,
      target: {
        type: "webTemplate",
        templateId: duplicateTemplate.id,
      },
    });
  }

  const resultAlias = resultAliases.find((alias) => alias.normalizedAlias === keyword);
  if (resultAlias) {
    conflicts.push({
      id: `result-alias:${resultAlias.normalizedAlias}`,
      message: `关键词与结果 alias 冲突：${resultAlias.alias} -> ${resultAlias.title}`,
      tone: "danger",
      blocking: true,
    });
  }

  if (normalizeAliasForConflict(toolMenuAlias) === keyword) {
    conflicts.push({
      id: "tools-alias",
      message: `关键词与快捷入口 Alias 冲突：${toolMenuAlias.trim()}`,
      tone: "danger",
      blocking: true,
      target: {
        type: "toolsAlias",
      },
    });
  }

  return conflicts;
}

export function customCommandNameConflictSources(
  draft: CustomCommandDraft,
  customCommands: CustomCommand[],
  options: { includeEmpty?: boolean } = {},
): ConflictSource[] {
  const conflicts: ConflictSource[] = [];
  const name = normalizeNameForConflict(draft.name);
  const draftStarted =
    draft.name.trim().length > 0 || draft.target.trim().length > 0 || Boolean(draft.id);

  if (!draftStarted && !options.includeEmpty) {
    return conflicts;
  }

  if (!name) {
    conflicts.push({
      id: "empty",
      message: "自定义命令名称不能为空",
      tone: "danger",
      blocking: true,
    });
    return conflicts;
  }

  const duplicateCommand = customCommands.find(
    (command) => command.id !== draft.id && normalizeNameForConflict(command.name) === name,
  );
  if (duplicateCommand) {
    conflicts.push({
      id: `custom-command:${duplicateCommand.id}`,
      message: `自定义命令名称已存在：${duplicateCommand.name}（${duplicateCommand.commandType} · ${previewConflictTarget(duplicateCommand.target)}）`,
      tone: "danger",
      blocking: true,
    });
  }

  return conflicts;
}

function previewConflictTarget(value: string): string {
  const preview = value.replace(/\s+/g, " ").trim();
  return preview.length > 48 ? `${preview.slice(0, 48)}...` : preview;
}

export function phraseTitleConflictSources(
  draft: PhraseDraft,
  phrases: Phrase[],
  options: { includeEmpty?: boolean } = {},
): ConflictSource[] {
  const conflicts: ConflictSource[] = [];
  const title = normalizeNameForConflict(draft.title);
  const draftStarted =
    draft.title.trim().length > 0 || draft.text.trim().length > 0 || Boolean(draft.id);

  if (!draftStarted && !options.includeEmpty) {
    return conflicts;
  }

  if (!title) {
    conflicts.push({
      id: "empty",
      message: "快捷短语标题不能为空",
      tone: "danger",
      blocking: true,
    });
    return conflicts;
  }

  const duplicatePhrase = phrases.find(
    (phrase) => phrase.id !== draft.id && normalizeNameForConflict(phrase.title) === title,
  );
  if (duplicatePhrase) {
    conflicts.push({
      id: `phrase:${duplicatePhrase.id}`,
      message: `快捷短语标题已存在：${duplicatePhrase.title}`,
      tone: "danger",
      blocking: true,
    });
  }

  return conflicts;
}
