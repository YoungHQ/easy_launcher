import React from "react";
import type { PathInputAccept, DroppedPathCandidate, PathInputAction } from "../../types/common";

type PathInputProps = {
  label: string;
  value: string;
  placeholder: string;
  accepts: PathInputAccept[];
  focusId?: string;
  editable?: boolean;
  actions: PathInputAction[];
  droppable?: boolean;
  onChange?: (value: string) => void;
  onCommit: (value: string, source?: DroppedPathCandidate) => void | Promise<void>;
};

type BackupSectionProps = {
  // Components
  PathInput: React.ComponentType<PathInputProps>;

  // Import/Export
  importPath: string;
  setImportPath: (path: string) => void;
  chooseImportPath: () => void;
  exportConfig: () => void;
  importConfig: () => void;
  applyImportPathWithUndo: (path: string, message: string, options: { showUnchangedMessage: boolean }) => void;
  lastExportPath: string | null;
  openLastExportDir: () => void;
  copyLastExportPath: () => void;
};

export function BackupSection({
  PathInput,
  importPath,
  setImportPath,
  chooseImportPath,
  exportConfig,
  importConfig,
  applyImportPathWithUndo,
  lastExportPath,
  openLastExportDir,
  copyLastExportPath,
}: BackupSectionProps) {
  return (
    <>
      <div className="settingsHeader">
        <strong>配置文件</strong>
        <small>导出当前配置，或从 JSON 文件导入</small>
      </div>
      <div className="configGuide">
        <span>
          <strong>导出内容</strong>
          包含快捷键、搜索源、权重、Everything 选项、AI 提示词模板、自定义命令、短语、网页模板和隐藏规则。
        </span>
        <span>
          <strong>安全</strong>
          AI API Key 不会写入导出文件；导入会跳过不支持的设置项。
        </span>
        <span>
          <strong>冲突</strong>
          同 ID 的条目会覆盖更新；不同 ID 但名称、标题或关键词重复时，导入会提示冲突并停止。
        </span>
      </div>
      <div className="settingRow pathInputRow">
        <PathInput
          label="路径"
          value={importPath}
          placeholder="导入 JSON 路径"
          accepts={["json"]}
          focusId="importPath"
          editable
          actions={[
            { id: "choose", label: "选择", onClick: chooseImportPath },
            { id: "export", label: "导出", onClick: exportConfig },
            { id: "import", label: "导入", onClick: importConfig },
          ]}
          onChange={setImportPath}
          onCommit={(path, source) => {
            applyImportPathWithUndo(path, "配置导入路径已填入", {
              showUnchangedMessage: Boolean(source),
            });
          }}
        />
      </div>
      {lastExportPath ? (
        <div className="settingRow pathInputRow">
          <PathInput
            label="最近导出"
            value={lastExportPath}
            placeholder="尚未导出配置"
            accepts={["json"]}
            droppable={false}
            actions={[
              { id: "openExportDir", label: "打开目录", onClick: openLastExportDir },
              { id: "copyExportPath", label: "复制路径", onClick: copyLastExportPath },
            ]}
            onCommit={() => undefined}
          />
        </div>
      ) : null}
    </>
  );
}
