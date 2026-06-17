import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import type {
  ActionNoticeAction,
  ErrorScope,
  UpdateCheckResult,
} from "../types";

type UseUpdateSettingsActionsOptions = {
  appVersion: string;
  includePrereleaseUpdates: boolean;
  updateCheckResult: UpdateCheckResult | null;
  dismissedUpdateTag: string | null;
  setAppVersion: Dispatch<SetStateAction<string>>;
  setIncludePrereleaseUpdates: Dispatch<SetStateAction<boolean>>;
  setUpdateCheckResult: Dispatch<SetStateAction<UpdateCheckResult | null>>;
  setIsCheckingUpdates: Dispatch<SetStateAction<boolean>>;
  setLastUpdateCheckAt: Dispatch<SetStateAction<string | null>>;
  setDismissedUpdateTag: Dispatch<SetStateAction<string | null>>;
  invokeWithError: <T>(
    scope: ErrorScope,
    title: string,
    operation: () => Promise<T>,
  ) => Promise<T | null>;
  setActionMessage: (message: string) => void;
  setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useUpdateSettingsActions({
  appVersion,
  includePrereleaseUpdates,
  updateCheckResult,
  dismissedUpdateTag,
  setAppVersion,
  setIncludePrereleaseUpdates,
  setUpdateCheckResult,
  setIsCheckingUpdates,
  setLastUpdateCheckAt,
  setDismissedUpdateTag,
  invokeWithError,
  setActionMessage,
  setActionMessageWithActions,
  showError,
  clearError,
}: UseUpdateSettingsActionsOptions) {
  async function toggleIncludePrereleaseUpdates() {
    const previousEnabled = includePrereleaseUpdates;
    const nextEnabled = !includePrereleaseUpdates;
    await invokeWithError("更新", "更新检查偏好保存失败", async () => {
      await invoke("set_setting", {
        key: "updates.check.include_prerelease",
        value: String(nextEnabled),
      });
      setIncludePrereleaseUpdates(nextEnabled);
      setUpdateCheckResult(null);
      setActionMessageWithActions(
        nextEnabled ? "更新检查已包含预发布版本" : "更新检查已排除预发布版本",
        [
          {
            id: "restoreIncludePrereleaseUpdates",
            label: "撤销",
            enabled: previousEnabled,
            expectedEnabled: nextEnabled,
          },
        ],
      );
      clearError();
    });
  }

  async function checkForUpdates() {
    setIsCheckingUpdates(true);
    try {
      const result = await invoke<UpdateCheckResult>("check_for_updates", {
        includePrerelease: includePrereleaseUpdates,
      });
      const checkedAt = new Date().toISOString();
      setUpdateCheckResult(result);
      setAppVersion(result.currentVersion || appVersion);
      setLastUpdateCheckAt(checkedAt);
      await invoke("set_setting", {
        key: "updates.check.last_checked_at",
        value: checkedAt,
      }).catch(() => undefined);

      if (result.error && !result.releaseUrl) {
        showError("更新", "更新检查失败", result.error);
        return;
      }

      if (result.isNewer) {
        setActionMessage(`发现新版本：${result.latestTag ?? result.latestVersion}`);
      } else if (result.error) {
        setActionMessage(result.error);
      } else {
        setActionMessage("已是最新版本");
      }
      clearError();
    } catch (error) {
      showError("更新", "更新检查失败", error);
    } finally {
      setIsCheckingUpdates(false);
    }
  }

  async function openLatestReleasePage() {
    const releaseUrl = updateCheckResult?.releaseUrl;
    if (!releaseUrl) {
      showError("更新", "没有可打开的 Release 页面");
      return;
    }

    try {
      await invoke("open_update_release_page", { url: releaseUrl });
      if (updateCheckResult?.latestTag) {
        await invoke("set_setting", {
          key: "updates.check.last_seen_tag",
          value: updateCheckResult.latestTag,
        }).catch(() => undefined);
      }
      setActionMessage("已打开 Release 页面");
      clearError();
    } catch (error) {
      showError("更新", "打开 Release 页面失败", error);
    }
  }

  async function copyUpdateDownloadUrl() {
    const downloadUrl = updateCheckResult?.assetDownloadUrl;
    if (!downloadUrl) {
      showError("更新", "当前 Release 没有可复制的 MSI 下载链接");
      return;
    }

    try {
      await invoke("copy_path", { path: downloadUrl });
      setActionMessage(`已复制下载链接：${updateCheckResult?.assetName ?? "MSI"}`);
      clearError();
    } catch (error) {
      try {
        await navigator.clipboard.writeText(downloadUrl);
        setActionMessage(`已复制下载链接：${updateCheckResult?.assetName ?? "MSI"}`);
        clearError();
      } catch {
        showError("更新", "复制下载链接失败", error);
      }
    }
  }

  async function dismissLatestUpdate() {
    const latestTag = updateCheckResult?.latestTag;
    if (!latestTag) {
      return;
    }

    const previousDismissedTag = dismissedUpdateTag;
    try {
      await invoke("set_setting", {
        key: "updates.check.dismissed_tag",
        value: latestTag,
      });
      setDismissedUpdateTag(latestTag);
      setActionMessageWithActions(`已忽略版本：${latestTag}`, [
        {
          id: "restoreDismissedUpdateTag",
          label: "撤销",
          tag: previousDismissedTag,
          expectedTag: latestTag,
        },
      ]);
      clearError();
    } catch (error) {
      showError("更新", "忽略版本失败", error);
    }
  }

  return {
    toggleIncludePrereleaseUpdates,
    checkForUpdates,
    openLatestReleasePage,
    copyUpdateDownloadUrl,
    dismissLatestUpdate,
  };
}
