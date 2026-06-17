// 搜索相关类型定义

export type ResultKind =
  | "app"
  | "file"
  | "command"
  | "calculator"
  | "aiAction"
  | "webSearch"
  | "tool";

export type ActionKind =
  | "launchApp"
  | "openFile"
  | "runCommand"
  | "copyText"
  | "aiTranslate"
  | "aiSummarize"
  | "openUrl";

export type SearchResult = {
  id: string;
  title: string;
  subtitle: string;
  kind: ResultKind;
  action: ActionKind;
  source: string;
  score: number;
  shortcut?: string;
  fileMetadata?: FileMetadata | null;
  iconPath?: string | null;
};

export type FileMetadata = {
  isDir: boolean;
  sizeBytes?: number | null;
  modifiedUnixSeconds?: number | null;
  extension?: string | null;
  fullPath: string;
};

export type SearchProgressEvent = {
  requestId: number;
  results: SearchResult[];
};

export type SearchIconUpdate = {
  resultId: string;
  iconPath: string;
};

export type SearchIconsUpdatedEvent = {
  requestId: number;
  icons: SearchIconUpdate[];
};

export type IconCacheStatus = {
  directory: string;
  fileCount: number;
  sizeBytes: number;
};

export type IconCacheClearResult = {
  clearedCount: number;
  status: IconCacheStatus;
};
