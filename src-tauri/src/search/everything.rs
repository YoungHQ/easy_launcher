use super::scoring::{
    compact_matches, fuzzy_match, matches_search_text, multi_word_match_score,
    normalize_path_match_text, normalize_query, ordered_char_score, path_segment_starts_with,
};
use super::{
    ActionKind, EverythingSearchOptions, ProviderTier, ResultKind, SearchContext, SearchProvider,
    SearchResult, SearchSource,
};
use crate::everything::{
    detect_everything_status, search_everything_http, try_search_everything_ipc, EverythingStatus,
};
use crate::file_metadata::read_file_metadata;
use crate::pinyin_search::pinyin_matches;
use std::collections::HashSet;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};

const MIN_FILE_SEARCH_QUERY_CHARS: usize = 2;
const MAX_DIRECT_PATH_RESULTS: usize = 30;
const MAX_DIRECTORY_SEARCH_RESULTS: usize = 30;
const MAX_DIRECTORY_SEARCH_VISITED: usize = 5000;
pub(super) const EVERYTHING_GENERAL_SEARCH_LIMIT: usize = 30;
const EVERYTHING_DIRECTORY_SEARCH_LIMIT: usize = 60;
pub(super) const EVERYTHING_PATH_ONLY_FILE_LIMIT: usize = 5;
const EVERYTHING_PATH_SUPPLEMENT_LIMIT: usize = 30;

#[derive(Clone, Debug, Eq, PartialEq)]
pub(super) struct DirectorySearchQuery {
    pub(super) directory: PathBuf,
    pub(super) search_term: String,
}

pub struct EverythingIpcProvider;

pub struct DirectPathProvider;

impl SearchProvider for DirectPathProvider {
    fn provider_id(&self) -> &'static str {
        "direct-path"
    }

    fn provider_tier(&self) -> ProviderTier {
        ProviderTier::Slow
    }

    fn source(&self) -> Option<SearchSource> {
        Some(SearchSource::Files)
    }

    fn search(&self, query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
        direct_path_results(query)
    }
}

impl SearchProvider for EverythingIpcProvider {
    fn provider_id(&self) -> &'static str {
        "everything-ipc"
    }

    fn provider_tier(&self) -> ProviderTier {
        ProviderTier::Slow
    }

    fn source(&self) -> Option<SearchSource> {
        Some(SearchSource::Files)
    }

    fn search(&self, query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
        if let Some(directory_query) = parse_directory_search_query(query) {
            if is_file_query_too_short(&directory_query.search_term) {
                return Vec::new();
            }

            if let Some(result) = everything_unavailable_result() {
                return vec![result];
            }

            let everything_query =
                everything_directory_search_query(&directory_query, everything_options(context));
            let (files, source_prefix) = search_everything_with_http_fallback(
                &everything_query,
                EVERYTHING_DIRECTORY_SEARCH_LIMIT,
                true,
            );
            return everything_results(
                filter_everything_directory_results(files, &directory_query.directory),
                source_prefix,
                &directory_query.search_term,
            );
        }

        if is_file_query_too_short(query) {
            return Vec::new();
        }

        if let Some(result) = everything_unavailable_result() {
            return vec![result];
        }

        let everything_options = everything_options(context);
        let everything_query = everything_search_query(query, everything_options);
        let match_path = everything_options.full_path;
        let (mut files, source_prefix) = search_everything_with_http_fallback(
            &everything_query,
            EVERYTHING_GENERAL_SEARCH_LIMIT,
            match_path,
        );
        let primary_result_count = files.len();
        let mut combined_source_prefix = source_prefix;
        if should_search_everything_path_supplement(primary_result_count, everything_options) {
            let (path_files, path_source_prefix) = search_everything_with_http_fallback(
                &everything_query,
                EVERYTHING_PATH_SUPPLEMENT_LIMIT,
                true,
            );
            files.extend(path_files);
            combined_source_prefix =
                combined_everything_source_prefix(combined_source_prefix, path_source_prefix);
        }
        if should_search_everything_folder_supplement(primary_result_count, everything_options) {
            let (folder_files, folder_source_prefix) = search_everything_with_http_fallback(
                &everything_folder_search_query(query),
                EVERYTHING_GENERAL_SEARCH_LIMIT,
                false,
            );
            files.extend(folder_files);
            combined_source_prefix =
                combined_everything_source_prefix(combined_source_prefix, folder_source_prefix);
            return everything_results(files, combined_source_prefix, query);
        }
        everything_results(files, combined_source_prefix, query)
    }
}

pub(super) fn search_everything_with_http_fallback(
    query: &str,
    limit: usize,
    match_path: bool,
) -> (Vec<crate::everything::EverythingFileResult>, &'static str) {
    match try_search_everything_ipc(query, limit, match_path) {
        Ok(results) => (results, "Everything IPC"),
        Err(_) => (
            search_everything_http(&everything_http_search_query(query, match_path), limit),
            "Everything HTTP",
        ),
    }
}

pub(super) fn should_search_everything_folder_supplement(
    primary_result_count: usize,
    options: EverythingSearchOptions,
) -> bool {
    !options.full_path && primary_result_count < EVERYTHING_GENERAL_SEARCH_LIMIT
}

pub(super) fn should_search_everything_path_supplement(
    primary_result_count: usize,
    options: EverythingSearchOptions,
) -> bool {
    !options.full_path
        && !options.search_content
        && primary_result_count < EVERYTHING_GENERAL_SEARCH_LIMIT
}

pub(super) fn combined_everything_source_prefix(
    primary_source_prefix: &'static str,
    supplement_source_prefix: &'static str,
) -> &'static str {
    if primary_source_prefix == supplement_source_prefix {
        primary_source_prefix
    } else {
        "Everything IPC/HTTP"
    }
}

pub(super) fn is_file_query_too_short(query: &str) -> bool {
    query.chars().count() < MIN_FILE_SEARCH_QUERY_CHARS
}

pub(super) fn parse_directory_search_query(query: &str) -> Option<DirectorySearchQuery> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return None;
    }

    let mut candidate = None;
    for (index, character) in trimmed.char_indices() {
        if !character.is_whitespace() {
            continue;
        }

        let directory_text = trimmed[..index].trim_end();
        let search_term = trimmed[index..].trim();
        if directory_text.is_empty()
            || search_term.is_empty()
            || !is_directory_search_path_candidate(directory_text)
        {
            continue;
        }

        let directory = expand_path_query(directory_text);
        if directory.is_dir() {
            candidate = Some(DirectorySearchQuery {
                directory,
                search_term: normalize_query(search_term),
            });
        }
    }

    candidate
}

fn is_directory_search_path_candidate(path: &str) -> bool {
    is_path_like(path) || path == "." || path == ".." || Path::new(path).is_absolute()
}

pub(super) fn directory_search_results(query: &DirectorySearchQuery) -> Vec<SearchResult> {
    let mut results = Vec::new();
    let mut stack = vec![query.directory.clone()];
    let mut visited = 0usize;

    while let Some(directory) = stack.pop() {
        if results.len() >= MAX_DIRECTORY_SEARCH_RESULTS || visited >= MAX_DIRECTORY_SEARCH_VISITED
        {
            break;
        }

        let Ok(entries) = fs::read_dir(&directory) else {
            continue;
        };
        let mut entries = entries.flatten().collect::<Vec<_>>();
        entries.sort_by(|left, right| {
            left.file_name()
                .to_string_lossy()
                .to_lowercase()
                .cmp(&right.file_name().to_string_lossy().to_lowercase())
        });

        for entry in entries {
            if results.len() >= MAX_DIRECTORY_SEARCH_RESULTS
                || visited >= MAX_DIRECTORY_SEARCH_VISITED
            {
                break;
            }
            visited += 1;

            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            let relative_path_text = path
                .strip_prefix(&query.directory)
                .unwrap_or(&path)
                .display()
                .to_string();
            if matches_search_text(&query.search_term, &name, &relative_path_text) {
                results.push(path_result_with_title(
                    name.clone(),
                    path.clone(),
                    "目录内搜索",
                    0.86,
                ));
            }

            if entry
                .file_type()
                .map(|file_type| file_type.is_dir())
                .unwrap_or(false)
            {
                stack.push(path);
            }
        }
    }

    results
}

fn everything_options(context: &SearchContext<'_>) -> EverythingSearchOptions {
    context.everything_options.copied().unwrap_or_default()
}

pub(super) fn everything_search_query(query: &str, options: EverythingSearchOptions) -> String {
    let query = normalize_query(query);
    if query.is_empty() {
        return String::new();
    }

    let base = if options.full_path {
        format!("path:{}", quote_everything_search_value(&query))
    } else {
        quote_everything_search_value(&query)
    };

    if options.search_content {
        format!("{base} | content:{}", quote_everything_search_value(&query))
    } else {
        base
    }
}

fn everything_folder_search_query(query: &str) -> String {
    format!(
        "folder:{}",
        quote_everything_search_value(&normalize_query(query))
    )
}

pub(super) fn everything_directory_search_query(
    query: &DirectorySearchQuery,
    options: EverythingSearchOptions,
) -> String {
    let directory = quote_everything_search_value(&query.directory.display().to_string());
    let search = everything_search_query(&query.search_term, options);
    format!("path:{directory} {search}")
}

pub(super) fn everything_http_search_query(query: &str, match_path: bool) -> String {
    if match_path && !query.trim_start().starts_with("path:") {
        format!("path:{}", quote_everything_search_value(query))
    } else {
        query.to_string()
    }
}

fn everything_unavailable_result() -> Option<SearchResult> {
    let status = detect_everything_status(None);
    everything_unavailable_result_from_status(status)
}

pub(super) fn everything_unavailable_result_from_status(
    status: EverythingStatus,
) -> Option<SearchResult> {
    if status.running {
        return None;
    }

    let (title, subtitle, action) = if !status.installed {
        (
            "安装 Everything 以启用文件搜索".to_string(),
            "https://www.voidtools.com/downloads/".to_string(),
            ActionKind::OpenUrl,
        )
    } else if let Some(path) = status.install_path {
        (
            "启动 Everything 以恢复文件搜索".to_string(),
            path,
            ActionKind::OpenFile,
        )
    } else {
        (
            "启动 Everything 以恢复文件搜索".to_string(),
            "Everything 已安装但未运行".to_string(),
            ActionKind::RunCommand,
        )
    };

    Some(SearchResult {
        id: "everything:diagnostic:not-ready".into(),
        title,
        subtitle,
        kind: ResultKind::Command,
        action,
        source: "Everything 诊断".into(),
        score: 0.62,
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    })
}

fn quote_everything_search_value(value: &str) -> String {
    if value.chars().any(char::is_whitespace) || value.contains('"') {
        format!("\"{}\"", value.replace('"', "\"\""))
    } else {
        value.to_string()
    }
}

pub(super) fn filter_everything_directory_results(
    files: Vec<crate::everything::EverythingFileResult>,
    directory: &Path,
) -> Vec<crate::everything::EverythingFileResult> {
    files
        .into_iter()
        .filter(|file| path_is_inside_directory(&file.path, directory))
        .take(MAX_DIRECTORY_SEARCH_RESULTS)
        .collect()
}

fn path_is_inside_directory(path: &str, directory: &Path) -> bool {
    let mut directory_text = normalize_path_match_text(&directory.display().to_string());
    if directory_text.ends_with('\\') {
        path_is_inside_normalized_directory(path, &directory_text)
    } else {
        directory_text.push('\\');
        path_is_inside_normalized_directory(path, &directory_text)
    }
}

fn path_is_inside_normalized_directory(path: &str, directory_prefix: &str) -> bool {
    let path = normalize_path_match_text(path);
    path.starts_with(directory_prefix) && path.len() > directory_prefix.len()
}

pub(super) fn direct_path_results(query: &str) -> Vec<SearchResult> {
    let query = query.trim();
    if query.is_empty() {
        return Vec::new();
    }

    if !query.chars().any(char::is_whitespace) && is_environment_variable_lookup(query) {
        return environment_path_results(query);
    }

    let expanded = expand_path_query(query);
    if expanded.exists() {
        return vec![path_result(expanded, "路径直达", 0.9)];
    }

    if let Some(directory_query) = parse_directory_search_query(query) {
        return directory_search_results(&directory_query);
    }

    if is_environment_variable_lookup(query) {
        return environment_path_results(query);
    }

    if is_path_like(query) {
        return child_path_results(&expanded);
    }

    Vec::new()
}

fn environment_path_results(query: &str) -> Vec<SearchResult> {
    let search = query.trim_matches('%').to_lowercase();
    let exact = query.starts_with('%') && query.ends_with('%') && query.len() > 2;

    env_path_entries()
        .into_iter()
        .filter(|(name, _)| {
            if exact {
                name.eq_ignore_ascii_case(&search)
            } else {
                name.to_lowercase().starts_with(&search)
            }
        })
        .take(MAX_DIRECT_PATH_RESULTS)
        .map(|(name, path)| {
            path_result_with_title(
                format!("%{}%", name.to_uppercase()),
                path,
                "环境变量路径",
                0.86,
            )
        })
        .collect()
}

fn child_path_results(path: &Path) -> Vec<SearchResult> {
    let Some(parent) = path.parent() else {
        return Vec::new();
    };
    let Some(search_name) = path.file_name().and_then(|name| name.to_str()) else {
        return Vec::new();
    };
    if search_name.is_empty() || !parent.is_dir() {
        return Vec::new();
    }

    let search_name = search_name.to_lowercase();
    let Ok(entries) = fs::read_dir(parent) else {
        return Vec::new();
    };

    entries
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().to_string();
            let name_lower = name.to_lowercase();
            if name_lower.starts_with(&search_name)
                || ordered_char_score(&search_name, &name_lower).is_some()
            {
                Some(path_result(entry.path(), "路径补全", 0.84))
            } else {
                None
            }
        })
        .take(MAX_DIRECT_PATH_RESULTS)
        .collect()
}

fn path_result(path: PathBuf, source: &str, score: f32) -> SearchResult {
    let title = path
        .file_name()
        .and_then(|name| name.to_str())
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| path.to_str().unwrap_or("路径"))
        .to_string();

    path_result_with_title(title, path, source, score)
}

fn path_result_with_title(title: String, path: PathBuf, source: &str, score: f32) -> SearchResult {
    let path_text = path.display().to_string();
    let metadata = read_file_metadata(&path_text);

    SearchResult {
        id: format!("file:{}", path_text.to_lowercase()),
        title,
        subtitle: path_text,
        kind: ResultKind::File,
        action: ActionKind::OpenFile,
        source: if metadata.is_dir {
            format!("{source} 目录")
        } else {
            format!("{source} 文件")
        },
        score,
        shortcut: Some("Enter".into()),
        file_metadata: Some(metadata),
        icon_path: None,
    }
}

fn is_environment_variable_lookup(query: &str) -> bool {
    query.starts_with('%') && query != "%%" && !query.contains(['\\', '/'])
}

fn env_path_entries() -> Vec<(String, PathBuf)> {
    let home_drive = env::var("HOMEDRIVE").unwrap_or_else(|_| "C:\\".into());
    let mut entries = env::vars()
        .filter_map(|(name, value)| {
            let path = normalize_env_path(&value, &home_drive)?;
            if path.is_dir() {
                Some((name, path))
            } else {
                None
            }
        })
        .collect::<Vec<_>>();

    entries.sort_by(|left, right| left.0.to_lowercase().cmp(&right.0.to_lowercase()));
    entries
}

pub(super) fn normalize_env_path(value: &str, home_drive: &str) -> Option<PathBuf> {
    let value = value.trim();
    if value.is_empty() || value.contains(';') {
        return None;
    }

    let path = PathBuf::from(value);
    if path.is_absolute() {
        Some(path)
    } else if value.starts_with(['\\', '/']) {
        Some(PathBuf::from(home_drive).join(value.trim_start_matches(['\\', '/'])))
    } else {
        None
    }
}

fn expand_path_query(query: &str) -> PathBuf {
    let expanded = expand_environment_variables(query);
    if let Some(stripped) = expanded
        .strip_prefix("~/")
        .or_else(|| expanded.strip_prefix("~\\"))
    {
        if let Ok(user_profile) = env::var("USERPROFILE") {
            return PathBuf::from(user_profile).join(stripped);
        }
    }

    PathBuf::from(expanded)
}

fn expand_environment_variables(query: &str) -> String {
    let mut expanded = String::new();
    let mut rest = query;

    while let Some(start) = rest.find('%') {
        expanded.push_str(&rest[..start]);
        let after_start = &rest[start + 1..];
        let Some(end) = after_start.find('%') else {
            expanded.push_str(&rest[start..]);
            return expanded;
        };

        let name = &after_start[..end];
        if name.is_empty() {
            expanded.push_str("%%");
        } else if let Ok(value) = env::var(name) {
            expanded.push_str(&value);
        } else {
            expanded.push('%');
            expanded.push_str(name);
            expanded.push('%');
        }
        rest = &after_start[end + 1..];
    }

    expanded.push_str(rest);
    expanded
}

fn is_path_like(query: &str) -> bool {
    query.contains(['\\', '/'])
        || query.starts_with("~/")
        || query.starts_with("~\\")
        || query.chars().nth(1) == Some(':')
        || query.contains('%')
}

pub(super) fn everything_results(
    mut files: Vec<crate::everything::EverythingFileResult>,
    source_prefix: &str,
    query: &str,
) -> Vec<SearchResult> {
    let query = normalize_query(query);
    let mut inferred_folders = infer_exact_parent_folder_results(&files, &query);
    if !inferred_folders.is_empty() {
        inferred_folders.append(&mut files);
        files = inferred_folders;
    }
    files = prune_everything_path_only_files(files, &query);

    files
        .into_iter()
        .map(|file| {
            let is_dir = file.is_folder;
            let score = everything_result_score(&file.name, &file.path, is_dir, &query);
            SearchResult {
                id: format!("file:{}", file.path.to_lowercase()),
                title: file.name,
                subtitle: file.path,
                kind: ResultKind::File,
                action: ActionKind::OpenFile,
                source: if is_dir {
                    format!("{source_prefix} 目录")
                } else {
                    format!("{source_prefix} 文件")
                },
                score,
                shortcut: Some("Enter".into()),
                file_metadata: None,
                icon_path: None,
            }
        })
        .collect()
}

fn prune_everything_path_only_files(
    files: Vec<crate::everything::EverythingFileResult>,
    query: &str,
) -> Vec<crate::everything::EverythingFileResult> {
    if query.is_empty() {
        return files;
    }

    let displayed_folders = files
        .iter()
        .filter(|file| file.is_folder)
        .map(|file| normalize_directory_prefix(&file.path))
        .collect::<HashSet<_>>();
    let mut path_only_files = 0usize;
    let mut pruned = Vec::with_capacity(files.len());

    for file in files {
        if file.is_folder || everything_name_matches_query(&file.name, query) {
            pruned.push(file);
            continue;
        }

        if displayed_folders
            .iter()
            .any(|folder| path_is_inside_normalized_directory(&file.path, folder))
        {
            continue;
        }

        if path_only_files >= EVERYTHING_PATH_ONLY_FILE_LIMIT {
            continue;
        }

        path_only_files += 1;
        pruned.push(file);
    }

    pruned
}

fn everything_name_matches_query(name: &str, query: &str) -> bool {
    let name = name.to_lowercase();
    name.contains(query)
        || multi_word_match_score(query, &name).is_some()
        || compact_matches(query, &name)
        || fuzzy_match(query, &name)
        || pinyin_matches(query, &name)
}

fn normalize_directory_prefix(path: &str) -> String {
    let mut normalized = normalize_path_match_text(path);
    if !normalized.ends_with('\\') {
        normalized.push('\\');
    }
    normalized
}

fn infer_exact_parent_folder_results(
    files: &[crate::everything::EverythingFileResult],
    query: &str,
) -> Vec<crate::everything::EverythingFileResult> {
    if query.is_empty() {
        return Vec::new();
    }

    let mut seen = HashSet::new();
    let mut results = Vec::new();

    for file in files {
        for ancestor in Path::new(&file.path).ancestors() {
            let Some(name) = ancestor.file_name().and_then(|name| name.to_str()) else {
                continue;
            };
            if !name.eq_ignore_ascii_case(query) {
                continue;
            }

            let path = ancestor.display().to_string();
            if seen.insert(normalize_path_match_text(&path)) {
                results.push(crate::everything::EverythingFileResult {
                    name: name.to_string(),
                    path,
                    is_folder: true,
                });
            }
        }
    }

    results
}

fn everything_result_score(name: &str, path: &str, is_dir: bool, query: &str) -> f32 {
    let name = name.to_lowercase();
    let path_text = normalize_path_match_text(path);
    let name_matches = everything_name_matches_query(&name, query);
    let mut score = if is_dir && name == query {
        0.88
    } else if is_dir && name.starts_with(query) {
        0.78
    } else if name == query {
        0.76
    } else if name.starts_with(query) {
        0.68
    } else if is_dir && path_segment_starts_with(&path_text, query) {
        0.62
    } else if path_segment_starts_with(&path_text, query) {
        if name_matches {
            0.56
        } else {
            0.34
        }
    } else {
        0.28
    };

    if path_text.contains("\\node_modules\\") || path_text.ends_with("\\node_modules") {
        score -= 0.2;
    }
    if path_text.contains("\\.git\\") || path_text.contains("\\target\\") {
        score -= 0.12;
    }

    let depth = path_text.matches('\\').count() as f32;
    score -= (depth * 0.006).min(0.12);

    score.max(0.1)
}
