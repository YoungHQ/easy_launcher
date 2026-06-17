import type { SearchResult, ResultContextAction, PinnedResult, ResultAlias, ActionKind } from "../types";
import { matchesRankableResult, matchesPathBackedResult, resultName, matchesCustomCommandSavableResult, matchesExcludableResult } from "./resultUtils";
import { isExecutablePath, isDirectoryResult } from "./validators";
import { exclusionPrefixForResult } from "./pathUtils";

const TODO_SNOOZE_MINUTES = 10;

export function contextActionsForResult(
  result: SearchResult,
  fileEditorPath = "",
  folderEditorPath = "",
  pinnedResults: PinnedResult[] = [],
  resultAliases: ResultAlias[] = [],
  actionLabels: Record<ActionKind, string>,
): ResultContextAction[] {
  if (result.id.startsWith("todo:")) {
    return [
      {
        id: "todoComplete",
        title: "完成",
        subtitle: result.title,
      },
      {
        id: "todoSnooze",
        title: `稍后 ${TODO_SNOOZE_MINUTES} 分钟`,
        subtitle: result.subtitle,
      },
      {
        id: "todoEditTime",
        title: "修改提醒时间",
        subtitle: result.subtitle,
      },
      {
        id: "todoEditText",
        title: "修改内容",
        subtitle: result.title,
      },
      {
        id: "todoDelete",
        title: "删除",
        subtitle: result.title,
        danger: true,
      },
    ];
  }

  const actions: ResultContextAction[] = [
    {
      id: "execute",
      title: actionLabels[result.action],
      subtitle: result.title,
    },
  ];

  if (result.id.startsWith("mark:")) {
    const pinned = pinnedResults.some((item) => item.resultId === result.id);
    actions.push({
      id: pinned ? "unpinResult" : "pinResult",
      title: pinned ? "取消置顶" : "置顶",
      subtitle: pinned ? "恢复为普通记录排序" : "固定在 /mark 顶部",
    });
    actions.push({
      id: "markEdit",
      title: "编辑",
      subtitle: "修改划词记录内容",
    });
    actions.push({
      id: "savePhrase",
      title: "保存为短语",
      subtitle: result.title,
    });
    actions.push({
      id: "markDelete",
      title: "删除",
      subtitle: result.title,
      danger: true,
    });
    return actions;
  }

  if (matchesRankableResult(result)) {
    const pinned = pinnedResults.some((item) => item.resultId === result.id);
    actions.push({
      id: pinned ? "unpinResult" : "pinResult",
      title: pinned ? "取消固定" : "固定到顶部",
      subtitle: pinned ? "恢复为普通排序" : "匹配搜索时优先显示",
    });
    actions.push({
      id: "addAlias",
      title: "添加 alias",
      subtitle: "输入短词快速命中此结果",
    });
    const aliases = resultAliases.filter((alias) => alias.resultId === result.id);
    if (aliases.length > 0) {
      actions.push({
        id: "deleteAlias",
        title: "删除 alias",
        subtitle: aliases.map((alias) => alias.alias).join(", "),
      });
    }
  }

  if (matchesPathBackedResult(result)) {
    actions.push(
      {
        id: "openParent",
        title: "打开所在目录",
        subtitle: result.subtitle,
      },
      {
        id: "revealPath",
        title: "在资源管理器中选中",
        subtitle: result.subtitle,
      },
      {
        id: "copyPath",
        title: "复制完整路径",
        subtitle: result.subtitle,
      },
      {
        id: "copyName",
        title: "复制名称",
        subtitle: resultName(result),
      },
      {
        id: "copyFile",
        title: "复制文件或目录本体",
        subtitle: result.subtitle,
      },
      {
        id: "showNativeContextMenu",
        title: "显示 Windows 原生右键菜单",
        subtitle: result.subtitle,
      },
      {
        id: "openTerminal",
        title: "在当前目录打开终端",
        subtitle: result.subtitle,
      },
    );
  }

  if (result.kind === "file") {
    const editorPath = isDirectoryResult(result) ? folderEditorPath : fileEditorPath;
    if (editorPath.trim()) {
      actions.push({
        id: "openConfiguredEditor",
        title: isDirectoryResult(result) ? "用配置目录编辑器打开" : "用配置编辑器打开",
        subtitle: editorPath,
      });
    }
  }

  if (matchesCustomCommandSavableResult(result)) {
    actions.push({
      id: "saveCustomCommand",
      title: "保存为自定义命令",
      subtitle: "加入命令设置，可从搜索框直接打开",
    });
  }

  if (isExecutablePath(result.subtitle)) {
    actions.push(
      {
        id: "setEverythingPath",
        title: "设为 Everything 程序",
        subtitle: result.subtitle,
      },
      {
        id: "setFileEditor",
        title: "设为文件编辑器",
        subtitle: result.subtitle,
      },
      {
        id: "setFolderEditor",
        title: "设为目录编辑器",
        subtitle: result.subtitle,
      },
    );
  }

  if (result.kind === "file" && isDirectoryResult(result)) {
    actions.push(
      {
        id: "addQuickAccess",
        title: "添加到快速访问",
        subtitle: result.subtitle,
      },
      {
        id: "removeQuickAccess",
        title: "从快速访问移除",
        subtitle: result.subtitle,
      },
    );
  }

  if (result.kind === "file") {
    actions.push({
      id: "openWith",
      title: "打开方式",
      subtitle: result.subtitle,
    });
  }

  if (result.kind === "app") {
    actions.push({
      id: "runAsAdmin",
      title: "以管理员运行",
      subtitle: result.subtitle,
    });
    actions.push({
      id: "runAsUser",
      title: "以其他用户运行",
      subtitle: "将打开 Windows runas 凭据提示",
    });
    if (result.subtitle.toLowerCase().endsWith(".lnk")) {
      actions.push({
        id: "openShortcutTargetParent",
        title: "打开目标所在目录",
        subtitle: result.subtitle,
      });
    }
  }

  if (matchesExcludableResult(result)) {
    actions.push({
      id: "deletePath",
      title: "删除文件或目录",
      subtitle: result.subtitle,
      danger: true,
    });
    actions.push({
      id: "hideResult",
      title: "隐藏此结果",
      subtitle: "写入隐藏规则，可在设置中恢复",
      danger: true,
    });
    actions.push({
      id: "hidePathPrefix",
      title: "隐藏此目录下结果",
      subtitle: `写入路径前缀规则：${exclusionPrefixForResult(result) || result.subtitle}`,
      danger: true,
    });
  }

  if (result.kind === "command") {
    actions.push({
      id: "copyPath",
      title: "复制命令文本",
      subtitle: result.subtitle,
    });
  }

  if (result.kind === "webSearch") {
    actions.push({
      id: "copyPath",
      title: "复制 URL",
      subtitle: result.subtitle,
    });
  }

  return actions;
}

export function contextActionResult(sourceResult: SearchResult, action: ResultContextAction): SearchResult {
  return {
    id: `context:${sourceResult.id}:${action.id}`,
    title: action.title,
    subtitle: action.subtitle,
    kind: action.danger ? "command" : sourceResult.kind,
    action: "runCommand",
    source: "上下文菜单",
    score: 1,
  };
}
