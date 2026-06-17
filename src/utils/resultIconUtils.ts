import type { SearchResult, FileMetadata } from "../types";

export function resultIcon(result: SearchResult, kindMarks: Record<string, string>): string {
  if (result.kind === "file") {
    if (result.fileMetadata?.isDir || result.source.includes("目录")) {
      return "DIR";
    }

    const extension = result.fileMetadata?.extension || extensionFromPath(result.subtitle);
    return fileExtensionIcon(extension);
  }

  if (result.kind === "app") {
    return result.subtitle.toLowerCase().endsWith(".lnk") ? "LNK" : "APP";
  }

  if (result.id.startsWith("custom-command:")) {
    return "CMD";
  }

  if (result.kind === "webSearch") {
    return webSearchIcon(result);
  }

  return kindMarks[result.kind];
}

export function webSearchIcon(result: SearchResult): string {
  const text = `${result.title} ${result.subtitle}`.toLowerCase();
  if (text.includes("github.com") || text.includes("github")) {
    return "GH";
  }
  if (text.includes("bing.com") || text.includes("bing") || text.includes("必应")) {
    return "BING";
  }
  if (text.includes("google.com") || text.includes("google")) {
    return "GO";
  }
  if (text.includes("stackoverflow.com") || text.includes("stack overflow")) {
    return "SO";
  }
  if (text.includes("developer.mozilla.org") || text.includes("mdn")) {
    return "MDN";
  }

  return "WEB";
}

export function extensionFromPath(path: string): string | null {
  const name = path.split(/[\\/]/).pop() ?? path;
  const index = name.lastIndexOf(".");
  return index > -1 && index < name.length - 1 ? name.slice(index + 1) : null;
}

export function fileExtensionIcon(extension?: string | null): string {
  const normalized = extension?.trim().toLowerCase();
  if (!normalized) {
    return "FILE";
  }

  const iconMap: Record<string, string> = {
    exe: "EXE",
    lnk: "LNK",
    html: "HTML",
    htm: "HTML",
    js: "JS",
    jsx: "JSX",
    ts: "TS",
    tsx: "TSX",
    json: "JSON",
    md: "MD",
    pdf: "PDF",
    png: "IMG",
    jpg: "IMG",
    jpeg: "IMG",
    webp: "IMG",
    svg: "SVG",
    zip: "ZIP",
    rar: "RAR",
    "7z": "7Z",
  };

  return iconMap[normalized] ?? normalized.slice(0, 4).toUpperCase();
}

export function formatFileMetadata(
  metadata: FileMetadata,
  formatFileSize: (bytes?: number | null) => string | null,
  formatModifiedTime: (unixSeconds?: number | null) => string | null,
): string {
  const parts = [
    metadata.isDir ? "目录" : metadata.extension ? metadata.extension.toUpperCase() : "文件",
    metadata.isDir ? null : formatFileSize(metadata.sizeBytes),
    formatModifiedTime(metadata.modifiedUnixSeconds),
    metadata.fullPath,
  ].filter((part): part is string => Boolean(part));

  return parts.join(" · ");
}
