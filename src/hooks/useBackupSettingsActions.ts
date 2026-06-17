import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  ActionNoticeAction,
  ConfigExportResult,
  ConfigImportPreviewResult,
  ConfigImportResult,
  ErrorScope,
  SearchResult,
} from "../types";

type UseBackupSettingsActionsOptions = {
  query: string;
  importPath: string;
  lastExportPath: string;
  setImportPath: Dispatch<SetStateAction<string>>;
  setLastExportPath: Dispatch<SetStateAction<string>>;
  reloadSettings: () => Promise<void>;
  invokeSearchWithRecents: (searchQuery: string) => Promise<SearchResult[] | null>;
  invokeWithError: <T>(
    scope: ErrorScope,
    title: string,
    operation: () => Promise<T>,
  ) => Promise<T | null>;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setActionMessage: (message: string) => void;
  setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useBackupSettingsActions({
  query,
  importPath,
  lastExportPath,
  setImportPath,
  setLastExportPath,
  reloadSettings,
  invokeSearchWithRecents,
  invokeWithError,
  setSearchResults,
  setActionMessage,
  setActionMessageWithActions,
  showError,
  clearError,
}: UseBackupSettingsActionsOptions) {
  async function exportConfig() {
    await invokeWithError("配置", "配置导出失败", async () => {
      const result = await invoke<ConfigExportResult>("export_config");
      setLastExportPath(result.path);
      setActionMessage(`已导出 ${result.settingCount} 项配置`);
      clearError();
    });
  }

  async function openLastExportDir() {
    if (!lastExportPath.trim()) {
      showError("配置", "没有可打开的导出路径");
      return;
    }

    await invokeWithError("系统", "打开导出目录失败", async () => {
      await invoke("open_parent_dir", { path: lastExportPath });
      setActionMessage("已打开导出目录");
      clearError();
    });
  }

  async function copyLastExportPath() {
    if (!lastExportPath.trim()) {
      showError("配置", "没有可复制的导出路径");
      return;
    }

    await invokeWithError("系统", "复制导出路径失败", async () => {
      await invoke("copy_path", { path: lastExportPath });
      setActionMessage("已复制导出路径");
      clearError();
    });
  }

  function applyImportPathWithUndo(
    nextPath: string,
    message = "配置导入路径已填入",
    options: { showUnchangedMessage?: boolean } = {},
  ) {
    const previousPath = importPath;
    const normalizedPath = nextPath.trim();
    setImportPath(normalizedPath);
    if (previousPath === normalizedPath) {
      if (options.showUnchangedMessage !== false) {
        setActionMessage(message);
      }
      clearError();
      return;
    }

    setActionMessageWithActions(message, [
      {
        id: "restoreImportPath",
        label: "撤销",
        path: previousPath,
        expectedPath: normalizedPath,
      },
    ]);
    clearError();
  }

  async function chooseImportPath() {
    try {
      const selected = await open({
        title: "选择配置 JSON",
        multiple: false,
        directory: false,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!selected || Array.isArray(selected)) {
        return;
      }

      applyImportPathWithUndo(selected);
    } catch (error) {
      showError("配置", "选择配置 JSON 失败", error);
    }
  }

  async function importConfig() {
    if (!importPath.trim()) {
      showError("配置", "请输入配置 JSON 路径");
      return;
    }

    await invokeWithError("配置", "配置导入失败", async () => {
      const preview = await invoke<ConfigImportPreviewResult>("preview_config_import", {
        path: importPath,
      });
      let scriptImportMode: "include" | "skip" | undefined;
      if (preview.scriptCount > 0) {
        const shouldReview = window.confirm(
          `导入的配置包含 ${preview.scriptCount} 条脚本命令。脚本命令会在你的计算机上执行任意代码。请确认配置来源可信后再导入。\n\n选择“确定”查看脚本内容，选择“取消”取消导入。`,
        );
        if (!shouldReview) {
          setActionMessage("已取消配置导入");
          clearError();
          return;
        }

        window.alert(formatScriptImportPreview(preview));
        const decision = window
          .prompt(
            "请选择脚本命令导入方式：\n\n输入 IMPORT：全部导入脚本命令和其他配置\n输入 SKIP：跳过脚本命令，只导入其他配置\n输入 CANCEL：取消导入",
            "CANCEL",
          )
          ?.trim()
          .toUpperCase();
        if (decision === "IMPORT") {
          scriptImportMode = "include";
        } else if (decision === "SKIP") {
          scriptImportMode = "skip";
        } else {
          setActionMessage("已取消配置导入");
          clearError();
          return;
        }
      }

      const result = await invoke<ConfigImportResult>("import_config", {
        path: importPath,
        scriptImportMode,
      });
      await reloadSettings();
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      setActionMessage(`已导入 ${result.importedCount} 项配置`);
      clearError();
    });
  }

  return {
    exportConfig,
    openLastExportDir,
    copyLastExportPath,
    applyImportPathWithUndo,
    chooseImportPath,
    importConfig,
  };
}

function formatScriptImportPreview(preview: ConfigImportPreviewResult): string {
  return preview.scripts
    .map((script, index) => {
      const shell = script.shell ?? "cmd";
      const keepWindow = script.keepWindow ?? true ? "保持窗口" : "执行完关闭";
      const policy =
        shell === "cmd" ? "" : `\n执行策略：${script.executionPolicy ?? "remoteSigned"}`;
      return [
        `${index + 1}. ${script.name}`,
        `Shell：${shell}`,
        `窗口：${keepWindow}${policy}`,
        "脚本内容：",
        script.target,
      ].join("\n");
    })
    .join("\n\n---\n\n");
}
