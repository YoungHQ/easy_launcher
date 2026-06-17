import type { EverythingStatus, EverythingStatusGuide, UpdateCheckResult, UpdateStatusGuide } from "../types";

export function everythingStatusGuideFromStatus(
  status: EverythingStatus | null,
): EverythingStatusGuide {
  if (!status) {
    return {
      tone: "neutral",
      title: "尚未检查 Everything",
      detail: "应用、命令、计算、短语等搜索源仍可使用；点击\"检查\"刷新文件搜索状态。",
    };
  }

  if (!status.installed) {
    return {
      tone: "warning",
      title: "未检测到 Everything",
      detail: "文件搜索需要 Everything；其他搜索源仍可使用。点击\"下载\"打开安装页。",
    };
  }

  if (!status.running) {
    return {
      tone: "warning",
      title: "Everything 已安装但未运行",
      detail: "启动 Everything 后再点击\"检查\"；在此之前应用、命令和其他来源仍会继续搜索。",
    };
  }

  return {
    tone: "ok",
    title: "Everything 文件搜索可用",
    detail: status.httpAvailable
      ? "IPC 搜索优先，HTTP 仅作为备用通道；可按需启用全路径或内容搜索。"
      : "IPC 搜索可用；HTTP 备用接口未开启，不影响默认文件搜索。",
  };
}

export function updateStatusGuideFromResult(
  result: UpdateCheckResult | null,
  checking: boolean,
  dismissedTag: string | null,
  lastCheckedAt: string | null,
  formatDateTime: (isoString: string) => string,
): UpdateStatusGuide {
  if (checking) {
    return {
      tone: "neutral",
      title: "正在检查更新",
      detail: "正在读取 GitHub Releases 元数据。",
    };
  }

  const lastChecked = lastCheckedAt ? `上次检查：${formatDateTime(lastCheckedAt)}` : "尚未检查";
  if (!result) {
    return {
      tone: "neutral",
      title: "尚未检查更新",
      detail: `${lastChecked}。检查更新只访问 GitHub Releases API。`,
    };
  }

  if (result.error && !result.releaseUrl) {
    return {
      tone: "warning",
      title: "检查失败",
      detail: result.error,
    };
  }

  const latest = result.latestTag ?? result.latestVersion ?? "未知版本";
  if (result.isNewer === true) {
    if (dismissedTag === result.latestTag) {
      return {
        tone: "neutral",
        title: `已忽略版本 ${latest}`,
        detail: "本次不会再突出提醒；仍可打开 Release 页面查看。",
      };
    }

    return {
      tone: "warning",
      title: `发现新版本 ${latest}`,
      detail: result.assetName
        ? `Release 已发布 MSI：${result.assetName}。`
        : "Release 页面可查看版本说明；当前未发现 MSI asset。",
    };
  }

  if (result.isNewer === false) {
    return {
      tone: "ok",
      title: "已是最新版本",
      detail: `当前版本 ${result.currentVersion}，最新 Release 为 ${latest}。`,
    };
  }

  return {
    tone: "warning",
    title: "发现发布信息但无法比较",
    detail: result.error ?? "Release tag 不是三段数字版本，可打开 Release 页面手动确认。",
  };
}
