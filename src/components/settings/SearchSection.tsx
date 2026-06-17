import React from "react";
import type {
  SearchSourceSettings,
  SearchWeightSettings,
  EverythingStatus,
  EverythingSearchOptions,
} from "../../types/settings";
import type { IconCacheStatus } from "../../types/search";
import type { PathInputAccept, PathInputCarryIn, CarryInSnapshot } from "../../types/common";
import { ToggleButton } from "../common/ToggleButton";
import { WeightInput } from "../common/WeightInput";

// SettingsActionGroup and PathInput are passed as children/elements from App.tsx
type SettingsActionGroupProps = {
  ariaLabel: string;
  menuLabel?: string;
  menuButtonClassName?: string;
  visibleCount?: number;
  actions: Array<{
    id: string;
    label: string;
    title?: string;
    className?: string;
    disabled?: boolean;
    onClick: () => void;
  }>;
};

type PathInputProps = {
  label: string;
  value: string;
  placeholder: string;
  accepts: PathInputAccept[];
  focusId: string;
  actions: Array<{ id: string; label: string; onClick: () => void }>;
  carryIn: PathInputCarryIn;
  onCommit: (path: string) => void;
};

type SearchSectionProps = {
  // Components from App.tsx
  SettingsActionGroup: React.ComponentType<SettingsActionGroupProps>;
  PathInput: React.ComponentType<PathInputProps>;

  // Search sources
  searchSources: SearchSourceSettings;
  searchSourceLabels: Record<string, string>;
  updateSearchSource: (source: keyof SearchSourceSettings, enabled: boolean) => void;

  // Smart ranking
  smartRankingEnabled: boolean;
  updateSmartRankingEnabled: (enabled: boolean) => void;
  clearRankingData: (type: "recent" | "query" | "all") => void;

  // Search weights
  searchWeights: SearchWeightSettings;
  searchWeightsAreDefault: boolean;
  updateSearchWeight: (source: keyof SearchWeightSettings, value: number) => void;
  resetSearchWeights: () => void;

  // Icon cache
  iconCacheStatus: IconCacheStatus | null;
  formatFileSize: (bytes: number) => string | null;
  refreshIconCacheStatus: () => void;
  clearIconCache: () => void;

  // Everything
  everythingAdvancedOpen: boolean;
  setEverythingAdvancedOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  everythingStatus: EverythingStatus | null;
  everythingStatusGuide: { tone: string; title: string; detail: string };
  everythingExePath: string;
  everythingSearchOptions: EverythingSearchOptions;
  chooseEverythingExePath: () => void;
  clearEverythingExePath: () => void;
  saveEverythingExePath: (path: string) => void;
  refreshEverythingStatus: () => void;
  openEverythingDownload: () => void;
  showEverythingHttpGuide: () => void;
  updateEverythingSearchOption: (
    option: keyof EverythingSearchOptions,
    enabled: boolean
  ) => void;
  carryInForPathInput: (
    snapshot: CarryInSnapshot | null,
    accepts: PathInputAccept[]
  ) => PathInputCarryIn;
  carryInSnapshot: CarryInSnapshot | null;

  // File editors
  fileEditorPath: string;
  folderEditorPath: string;
  chooseEditorPath: (type: "file" | "folder") => void;
  clearEditorPath: (type: "file" | "folder") => void;
  saveEditorPaths: (filePath: string, folderPath: string) => void;
};

export function SearchSection({
  SettingsActionGroup,
  PathInput,
  searchSources,
  searchSourceLabels,
  updateSearchSource,
  smartRankingEnabled,
  updateSmartRankingEnabled,
  clearRankingData,
  searchWeights,
  searchWeightsAreDefault,
  updateSearchWeight,
  resetSearchWeights,
  iconCacheStatus,
  formatFileSize,
  refreshIconCacheStatus,
  clearIconCache,
  everythingAdvancedOpen,
  setEverythingAdvancedOpen,
  everythingStatus,
  everythingStatusGuide,
  everythingExePath,
  everythingSearchOptions,
  chooseEverythingExePath,
  clearEverythingExePath,
  saveEverythingExePath,
  refreshEverythingStatus,
  openEverythingDownload,
  showEverythingHttpGuide,
  updateEverythingSearchOption,
  carryInForPathInput,
  carryInSnapshot,
  fileEditorPath,
  folderEditorPath,
  chooseEditorPath,
  clearEditorPath,
  saveEditorPaths,
}: SearchSectionProps) {
  return (
    <>
      <div className="settingsHeader">
        <strong>搜索设置</strong>
        <small>选择参与搜索的来源，并调整结果排序权重</small>
      </div>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>搜索来源</strong>
          <small>关闭后对应来源不参与普通搜索；Slash 直接入口不受影响</small>
        </div>
        <div className="sourceToggles" aria-label="搜索源开关">
          <ToggleButton
            active={searchSources.apps}
            label={searchSourceLabels.apps}
            onClick={() => updateSearchSource("apps", !searchSources.apps)}
          />
          <ToggleButton
            active={searchSources.files}
            label={searchSourceLabels.files}
            onClick={() => updateSearchSource("files", !searchSources.files)}
          />
          <ToggleButton
            active={searchSources.calculator}
            label={searchSourceLabels.calculator}
            onClick={() => updateSearchSource("calculator", !searchSources.calculator)}
          />
          <ToggleButton
            active={searchSources.system}
            label={searchSourceLabels.system}
            onClick={() => updateSearchSource("system", !searchSources.system)}
          />
          <ToggleButton
            active={searchSources.ai}
            label="AI"
            onClick={() => updateSearchSource("ai", !searchSources.ai)}
          />
          <ToggleButton
            active={searchSources.phrase}
            label={searchSourceLabels.phrase}
            onClick={() => updateSearchSource("phrase", !searchSources.phrase)}
          />
          <ToggleButton
            active={searchSources.webSearch}
            label={searchSourceLabels.webSearch}
            onClick={() => updateSearchSource("webSearch", !searchSources.webSearch)}
          />
          <ToggleButton
            active={searchSources.tools}
            label={searchSourceLabels.tools}
            onClick={() => updateSearchSource("tools", !searchSources.tools)}
          />
        </div>
      </div>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>智能排序</strong>
          <small>最近使用和查询词学习只保存在本机；固定结果和 alias 不受此开关影响</small>
        </div>
        <div className="sourceToggles" aria-label="智能排序操作">
          <ToggleButton
            active={smartRankingEnabled}
            label={`习惯学习${smartRankingEnabled ? "开" : "关"}`}
            onClick={() => updateSmartRankingEnabled(!smartRankingEnabled)}
          />
          <SettingsActionGroup
            ariaLabel="学习数据操作"
            menuLabel="清空数据"
            menuButtonClassName="sourceToggle"
            visibleCount={0}
            actions={[
              {
                id: "clearRecent",
                label: "清空最近",
                title: "只清空最近打开和最近使用记录",
                className: "sourceToggle",
                onClick: () => clearRankingData("recent"),
              },
              {
                id: "clearQuery",
                label: "清空学习",
                title: "只清空查询词学习数据",
                className: "sourceToggle",
                onClick: () => clearRankingData("query"),
              },
              {
                id: "clearAll",
                label: "清空全部",
                title: "清空最近记录和查询词学习数据",
                className: "sourceToggle dangerToggle",
                onClick: () => clearRankingData("all"),
              },
            ]}
          />
        </div>
        <small className="settingsHint">
          固定结果和 alias 通过搜索结果右键菜单管理，不会被清空学习数据删除。
        </small>
      </div>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>权重微调</strong>
          <small>只有需要改变默认排序倾向时再调整；1.0 表示默认权重</small>
        </div>
        <div className="templatePicker compact" aria-label="搜索权重推荐值">
          <span>推荐</span>
          <button
            type="button"
            className="secondaryButton"
            onClick={resetSearchWeights}
            disabled={searchWeightsAreDefault}
          >
            默认 1.0
          </button>
        </div>
        <div
          className="weightToggles"
          data-settings-focus="searchWeights"
          tabIndex={-1}
          aria-label="搜索权重"
        >
          <WeightInput
            label={searchSourceLabels.apps}
            value={searchWeights.apps}
            onChange={(value) => updateSearchWeight("apps", value)}
          />
          <WeightInput
            label={searchSourceLabels.files}
            value={searchWeights.files}
            onChange={(value) => updateSearchWeight("files", value)}
          />
          <WeightInput
            label={searchSourceLabels.calculator}
            value={searchWeights.calculator}
            onChange={(value) => updateSearchWeight("calculator", value)}
          />
          <WeightInput
            label={searchSourceLabels.system}
            value={searchWeights.system}
            onChange={(value) => updateSearchWeight("system", value)}
          />
          <WeightInput
            label="AI"
            value={searchWeights.ai}
            onChange={(value) => updateSearchWeight("ai", value)}
          />
          <WeightInput
            label={searchSourceLabels.phrase}
            value={searchWeights.phrase}
            onChange={(value) => updateSearchWeight("phrase", value)}
          />
          <WeightInput
            label={searchSourceLabels.webSearch}
            value={searchWeights.webSearch}
            onChange={(value) => updateSearchWeight("webSearch", value)}
          />
          <WeightInput
            label={searchSourceLabels.tools}
            value={searchWeights.tools}
            onChange={(value) => updateSearchWeight("tools", value)}
          />
        </div>
      </div>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>结果图标缓存</strong>
          <small>
            {iconCacheStatus
              ? `${iconCacheStatus.fileCount} 个文件 · ${formatFileSize(iconCacheStatus.sizeBytes) ?? "0 B"}`
              : "尚未读取图标缓存"}
          </small>
        </div>
        <div className="settingRow iconCacheRow">
          <span className="settingLabel">目录</span>
          <span
            className={iconCacheStatus ? "pathPreview configured" : "pathPreview"}
            title={iconCacheStatus?.directory || undefined}
          >
            {iconCacheStatus?.directory || "本地图标缓存目录"}
          </span>
          <SettingsActionGroup
            ariaLabel="图标缓存操作"
            actions={[
              {
                id: "refreshIconCache",
                label: "刷新",
                onClick: refreshIconCacheStatus,
              },
              {
                id: "clearIconCache",
                label: "清空缓存",
                title: "清空本地图标缓存，下次搜索会重新生成",
                className: "dangerButton",
                disabled: !iconCacheStatus || iconCacheStatus.fileCount === 0,
                onClick: clearIconCache,
              },
            ]}
          />
        </div>
        <small className="settingsHint">
          只保存本机 Shell 提取出的 32x32 PNG；搜索词、路径和文件信息不会上传。
        </small>
      </div>
      <div
        className={
          everythingAdvancedOpen
            ? "settingsSubsection advancedSubsection open"
            : "settingsSubsection advancedSubsection"
        }
      >
        <div className="settingsHeader compact collapsibleHeader">
          <span className="settingsHeaderText">
            <strong>Everything 高级选项</strong>
            <small>{everythingStatus?.message ?? "用于文件搜索的 Everything 查询参数"}</small>
          </span>
          <button
            type="button"
            className="advancedToggle"
            aria-expanded={everythingAdvancedOpen}
            aria-controls="everythingAdvancedOptions"
            onClick={() => setEverythingAdvancedOpen((open) => !open)}
          >
            {everythingAdvancedOpen ? "收起" : "展开"}
          </button>
        </div>
        {everythingAdvancedOpen ? (
          <div
            id="everythingAdvancedOptions"
            className="advancedContent"
            data-settings-focus="everythingOptions"
            tabIndex={-1}
          >
            <div className={`everythingStatusGuide ${everythingStatusGuide.tone}`}>
              <strong>{everythingStatusGuide.title}</strong>
              <span>{everythingStatusGuide.detail}</span>
            </div>
            <div className="configGuide">
              <span>
                <strong>版本支持</strong>
                支持普通 Installer / Portable 版 Everything；不建议使用 Lite 版，因为 Lite
                移除了 IPC 和 HTTP Server，文件搜索无法正常关联。
              </span>
              <span>
                <strong>关联逻辑</strong>
                Easy Launcher 会连接正在运行的 <code>Everything.exe</code>，优先使用 IPC
                查询；IPC 失败时才尝试本机 <code>127.0.0.1:8080</code> 的 HTTP Server
                备用接口。
              </span>
            </div>
            <div className="settingRow pathInputRow">
              <PathInput
                label="程序"
                value={everythingExePath || everythingStatus?.installPath || ""}
                placeholder="自动检测 Everything.exe"
                accepts={["program"]}
                focusId="everythingPath"
                actions={[
                  { id: "choose", label: "选择", onClick: chooseEverythingExePath },
                  { id: "clear", label: "清除", onClick: clearEverythingExePath },
                ]}
                carryIn={carryInForPathInput(carryInSnapshot, ["program"])}
                onCommit={(path) => saveEverythingExePath(path)}
              />
            </div>
            <small className="settingsHint">
              选择 Portable 版或非常规安装位置的 Everything.exe；留空时使用自动检测。
            </small>
            <div className="sourceToggles" aria-label="Everything 高级搜索选项">
              <SettingsActionGroup
                ariaLabel="Everything 状态操作"
                menuLabel="更多检测"
                menuButtonClassName="sourceToggle"
                visibleCount={1}
                actions={[
                  {
                    id: "refreshEverything",
                    label: "检查",
                    className: "sourceToggle",
                    onClick: refreshEverythingStatus,
                  },
                  ...(everythingStatus && !everythingStatus.installed
                    ? [
                        {
                          id: "downloadEverything",
                          label: "下载 Everything",
                          title: "打开 Everything 下载页面",
                          className: "sourceToggle",
                          onClick: openEverythingDownload,
                        },
                      ]
                    : []),
                  ...(everythingStatus?.installed &&
                  everythingStatus.running &&
                  !everythingStatus.httpAvailable
                    ? [
                        {
                          id: "showHttpGuide",
                          label: "HTTP 指引",
                          title: "查看 HTTP Server 备用接口配置说明",
                          className: "sourceToggle",
                          onClick: showEverythingHttpGuide,
                        },
                      ]
                    : []),
                ]}
              />
              <ToggleButton
                active={everythingSearchOptions.fullPath}
                label="全路径"
                onClick={() =>
                  updateEverythingSearchOption(
                    "fullPath",
                    !everythingSearchOptions.fullPath,
                  )
                }
              />
              <ToggleButton
                active={everythingSearchOptions.searchContent}
                label="内容"
                onClick={() =>
                  updateEverythingSearchOption(
                    "searchContent",
                    !everythingSearchOptions.searchContent,
                  )
                }
              />
            </div>
            <small className="settingsHint">
              全路径会匹配完整路径；内容搜索可能较慢，需 Everything 已启用内容索引或支持内容查询。
            </small>
          </div>
        ) : (
          <small className="settingsHint advancedCollapsedHint">
            展开后可配置 Everything.exe、全路径匹配、内容搜索和检测动作；设置搜索命中时会自动展开。
          </small>
        )}
      </div>
      <div className="settingsSubsection">
        <div className="settingsHeader compact">
          <strong>文件编辑器</strong>
          <small>配置后，文件和目录结果的上下文菜单会显示对应编辑器动作</small>
        </div>
        <div className="settingRow pathInputRow">
          <PathInput
            label="文件"
            value={fileEditorPath}
            placeholder="未配置文件编辑器"
            accepts={["program"]}
            focusId="fileEditor"
            actions={[
              { id: "choose", label: "选择", onClick: () => chooseEditorPath("file") },
              { id: "clear", label: "清除", onClick: () => clearEditorPath("file") },
            ]}
            carryIn={carryInForPathInput(carryInSnapshot, ["program"])}
            onCommit={(path) => saveEditorPaths(path, folderEditorPath)}
          />
        </div>
        <div className="settingRow pathInputRow">
          <PathInput
            label="目录"
            value={folderEditorPath}
            placeholder="未配置目录编辑器"
            accepts={["program"]}
            focusId="folderEditor"
            actions={[
              { id: "choose", label: "选择", onClick: () => chooseEditorPath("folder") },
              { id: "clear", label: "清除", onClick: () => clearEditorPath("folder") },
            ]}
            carryIn={carryInForPathInput(carryInSnapshot, ["program"])}
            onCommit={(path) => saveEditorPaths(fileEditorPath, path)}
          />
        </div>
        <small className="settingsHint">
          选择编辑器可执行文件；清除后隐藏对应菜单项。启动时会把当前文件或目录路径作为参数传给编辑器。
        </small>
      </div>
    </>
  );
}
