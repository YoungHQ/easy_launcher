import React from "react";
import type { UpdateCheckResult, UpdateStatusGuide } from "../../types/settings";

type SettingsActionGroupProps = {
  ariaLabel: string;
  visibleCount: number;
  actions: Array<{
    id: string;
    label: string;
    focusId?: string;
    title?: string;
    className?: string;
    disabled?: boolean;
    onClick: () => void;
  }>;
};

type UpdatesSectionProps = {
  // Components
  SettingsActionGroup: React.ComponentType<SettingsActionGroupProps>;

  // Version & status
  appVersion: string;
  updateStatusGuide: UpdateStatusGuide;

  // Update check
  isCheckingUpdates: boolean;
  checkForUpdates: () => void;
  updateCheckResult: UpdateCheckResult | null;
  openLatestReleasePage: () => void;
  copyUpdateDownloadUrl: () => void;
  dismissedUpdateTag: string | null;
  dismissLatestUpdate: () => void;

  // Prerelease
  includePrereleaseUpdates: boolean;
  toggleIncludePrereleaseUpdates: () => void;

  // Formatting
  formatDateTime: (value: string) => string;
};

export function UpdatesSection({
  SettingsActionGroup,
  appVersion,
  updateStatusGuide,
  isCheckingUpdates,
  checkForUpdates,
  updateCheckResult,
  openLatestReleasePage,
  copyUpdateDownloadUrl,
  dismissedUpdateTag,
  dismissLatestUpdate,
  includePrereleaseUpdates,
  toggleIncludePrereleaseUpdates,
  formatDateTime,
}: UpdatesSectionProps) {
  return (
    <>
      <div className="settingsHeader">
        <strong>更新</strong>
        <small>当前版本 {appVersion}</small>
      </div>
      <div className={`updateStatusGuide ${updateStatusGuide.tone}`}>
        <strong>{updateStatusGuide.title}</strong>
        <span>{updateStatusGuide.detail}</span>
      </div>
      <div className="settingRow systemButtonRow">
        <span className="settingLabel">Release</span>
        <SettingsActionGroup
          ariaLabel="Release 操作"
          visibleCount={1}
          actions={[
            {
              id: "checkUpdates",
              label: isCheckingUpdates ? "正在检查" : "检查更新",
              focusId: "checkUpdates",
              disabled: isCheckingUpdates,
              onClick: checkForUpdates,
            },
            {
              id: "openRelease",
              label: "打开 Release",
              title: "打开最新版本发布页面",
              className: "secondaryButton",
              disabled: !updateCheckResult?.releaseUrl,
              onClick: openLatestReleasePage,
            },
            {
              id: "copyMsiLink",
              label: "复制 MSI 链接",
              title: "复制最新 MSI 安装包下载地址",
              className: "secondaryButton",
              disabled: !updateCheckResult?.assetDownloadUrl,
              onClick: copyUpdateDownloadUrl,
            },
            {
              id: "dismissVersion",
              label: "忽略此版本",
              title: "当前最新版本不再提醒",
              className: "secondaryButton",
              disabled:
                !updateCheckResult?.latestTag ||
                !updateCheckResult?.isNewer ||
                dismissedUpdateTag === updateCheckResult.latestTag,
              onClick: dismissLatestUpdate,
            },
          ]}
        />
      </div>
      <div className="settingRow settingButtonRow">
        <span className="settingLabel">预发布</span>
        <button
          className={includePrereleaseUpdates ? "sourceToggle active" : "sourceToggle"}
          type="button"
          aria-pressed={includePrereleaseUpdates}
          onClick={toggleIncludePrereleaseUpdates}
        >
          包含预发布{includePrereleaseUpdates ? "开" : "关"}
        </button>
      </div>
      <div className="updateMetaGrid">
        <span>
          <strong>最新版本</strong>
          <small>{updateCheckResult?.latestTag ?? "尚未检查"}</small>
        </span>
        <span>
          <strong>发布时间</strong>
          <small>
            {updateCheckResult?.publishedAt
              ? formatDateTime(updateCheckResult.publishedAt)
              : "未知"}
          </small>
        </span>
        <span>
          <strong>安装包</strong>
          <small>{updateCheckResult?.assetName ?? "暂无 MSI asset"}</small>
        </span>
      </div>
      <small className="settingsHint">
        更新检查只请求 GitHub Releases API；下载安装仍由用户从 Release 页面确认。
      </small>
    </>
  );
}
