use super::calculator;
use super::everything::{DirectPathProvider, EverythingIpcProvider};
use super::scoring::{
    alias_match_score, app_source_boost, compact_query, fuzzy_match, matches_alias,
    matches_search_text, multi_word_match_score, ordered_char_score,
};
use super::{
    custom_command_result, parse_web_search_template_query, phrase_result,
    tool_result_to_search_result, web_search_input_query_with_route, ActionKind, ResultKind,
    SearchContext, SearchCore, SearchProvider, SearchResult, SearchSource,
};
use crate::apps::{scan_apps, SearchableAppEntry};
use crate::pinyin_search::{pinyin_index_matches, pinyin_matches};
use crate::storage::{CustomCommand, WebSearchTemplate};
use crate::tools::tool_results;
use std::collections::HashSet;

pub struct AppProvider;

impl SearchProvider for AppProvider {
    fn provider_id(&self) -> &'static str {
        "apps"
    }

    fn source(&self) -> Option<SearchSource> {
        Some(SearchSource::Apps)
    }

    fn search(&self, query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
        // query 在此前已被 normalize_query（trim + lowercase）。预把 query 紧凑化一次，
        // 供 compact_matches 复用，避免每个 app 重复计算。
        let compact_query_value = compact_query(query);
        scan_apps()
            .iter()
            .filter(|app| {
                app_entry_matches(query, compact_query_value.as_deref(), app)
                    || app
                        .entry
                        .aliases
                        .iter()
                        .any(|alias| matches_alias(query, alias))
            })
            .map(|app| {
                let recent_score = context
                    .recent_scores
                    .and_then(|scores| scores.get(&app.entry.id))
                    .copied()
                    .unwrap_or(0.0);
                let alias_score = app
                    .entry
                    .aliases
                    .iter()
                    .map(|alias| alias_match_score(query, alias))
                    .fold(0.0, f32::max);

                SearchResult {
                    score: 0.5 + app_source_boost(&app.entry.source) + alias_score + recent_score,
                    id: app.entry.id.clone(),
                    title: app.entry.name.clone(),
                    subtitle: app.entry.path.clone(),
                    kind: ResultKind::App,
                    action: ActionKind::LaunchApp,
                    source: app.entry.source.clone(),
                    shortcut: Some("Enter".into()),
                    file_metadata: None,
                    icon_path: None,
                }
            })
            .collect()
    }
}

/// 用预计算字段复刻 [`matches_search_text`] 的过滤判定，逐条等价、无行为差异。
/// `query` 已 normalize（小写、trim）；`compact_query_value` 是 `compact_query(query)`
/// 的结果（调用方算一次复用）。
pub(super) fn app_entry_matches(
    query: &str,
    compact_query_value: Option<&str>,
    app: &SearchableAppEntry,
) -> bool {
    if query.is_empty() {
        return true;
    }

    app.name_lower.contains(query)
        || app.path_lower.contains(query)
        || multi_word_match_score(query, &app.name_lower).is_some()
        // compact_matches(query, name)：query 与 name 各紧凑化后包含判定。
        || matches!(
            (compact_query_value, app.name_compact.as_deref()),
            (Some(q), Some(name)) if name.contains(q)
        )
        // fuzzy_match(query, name)：对 name 的小写形式做有序字符匹配。
        || ordered_char_score(query, &app.name_lower).is_some()
        || pinyin_index_matches(query, &app.name_pinyin)
        || pinyin_index_matches(query, &app.path_pinyin)
}

pub struct BuiltinProvider;

impl SearchProvider for BuiltinProvider {
    fn provider_id(&self) -> &'static str {
        "builtin"
    }

    fn source(&self) -> Option<SearchSource> {
        None
    }

    fn search(&self, query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
        let mut results = builtin_results(_context);
        if _context.enabled_sources.contains(&SearchSource::Calculator) {
            if let Some(result) = calculator::calculator_result(query) {
                results.push(result);
            }
        }

        results
            .into_iter()
            .filter(|result| {
                matches_search_text(query, &result.title, &result.subtitle)
                    || result.source.to_lowercase().contains(query)
                    || pinyin_matches(query, &result.source)
            })
            .collect()
    }
}

fn builtin_results(context: &SearchContext<'_>) -> Vec<SearchResult> {
    if !context.enabled_sources.contains(&SearchSource::Ai) {
        return Vec::new();
    }

    Vec::new()
}

pub fn default_search_core() -> SearchCore {
    SearchCore::new(vec![
        Box::new(AppProvider),
        Box::new(DirectPathProvider),
        Box::new(EverythingIpcProvider),
        Box::new(SystemCommandProvider),
        Box::new(PhraseProvider),
        Box::new(WebSearchProvider),
        Box::new(ToolProvider),
        Box::new(BuiltinProvider),
    ])
}

pub struct ToolProvider;

impl SearchProvider for ToolProvider {
    fn provider_id(&self) -> &'static str {
        "tools"
    }

    fn source(&self) -> Option<SearchSource> {
        Some(SearchSource::Tools)
    }

    fn search(&self, query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
        let password_options = context.password_options.cloned().unwrap_or_default();
        tool_results(query, &password_options, "")
            .into_iter()
            .map(tool_result_to_search_result)
            .collect()
    }
}

pub struct PhraseProvider;

impl SearchProvider for PhraseProvider {
    fn provider_id(&self) -> &'static str {
        "phrases"
    }

    fn source(&self) -> Option<SearchSource> {
        Some(SearchSource::Phrase)
    }

    fn search(&self, query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
        let Some(phrases) = context.phrases else {
            return Vec::new();
        };

        phrases
            .iter()
            .filter(|phrase| matches_search_text(query, &phrase.title, &phrase.text))
            .map(phrase_result)
            .collect()
    }
}

pub struct WebSearchProvider;

impl SearchProvider for WebSearchProvider {
    fn provider_id(&self) -> &'static str {
        "web-search"
    }

    fn source(&self) -> Option<SearchSource> {
        Some(SearchSource::WebSearch)
    }

    fn search(&self, query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
        let Some(templates) = context.web_search_templates else {
            return Vec::new();
        };
        let (web_query, explicit_web_route) = web_search_input_query_with_route(query);
        if web_query.is_empty() {
            return Vec::new();
        }

        if let Some((template, search_query)) =
            parse_web_search_template_query(web_query, templates)
        {
            return vec![web_search_result(&template, &search_query, 0.9)];
        }

        if explicit_web_route || is_web_search_only(context.enabled_sources) {
            if let Some(template) = default_web_search_template(templates) {
                return vec![web_search_result(template, web_query, 0.86)];
            }
        }

        templates
            .iter()
            .filter(|template| {
                matches_search_text(web_query, &template.keyword, &template.name)
                    || matches_search_text(web_query, &template.name, &template.keyword)
                    || fuzzy_match(web_query, &template.keyword)
                    || pinyin_matches(web_query, &template.name)
            })
            .map(|template| web_search_result(template, web_query, 0.58))
            .collect()
    }
}

fn is_web_search_only(enabled_sources: &HashSet<SearchSource>) -> bool {
    enabled_sources.len() == 1 && enabled_sources.contains(&SearchSource::WebSearch)
}

fn default_web_search_template(templates: &[WebSearchTemplate]) -> Option<&WebSearchTemplate> {
    templates
        .iter()
        .find(|template| template.keyword.eq_ignore_ascii_case("web"))
        .or_else(|| templates.first())
}

pub(super) fn web_search_result(
    template: &WebSearchTemplate,
    query: &str,
    score: f32,
) -> SearchResult {
    let url = expand_web_search_url(&template.url_template, query);

    SearchResult {
        id: format!("{}:{}", template.id, query),
        title: format!("{} 搜索 {}", template.name, query),
        subtitle: url,
        kind: ResultKind::WebSearch,
        action: ActionKind::OpenUrl,
        source: "网页搜索".into(),
        score,
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    }
}

pub(super) fn web_search_template_entry_result(template: &WebSearchTemplate) -> SearchResult {
    SearchResult {
        id: format!("quick-entry-web-template:{}", template.id),
        title: template.keyword.clone(),
        subtitle: format!("{} · {}", template.name, template.url_template),
        kind: ResultKind::WebSearch,
        action: ActionKind::RunCommand,
        source: "网页搜索模板".into(),
        score: 0.82,
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    }
}

pub fn expand_web_search_url(url_template: &str, query: &str) -> String {
    url_template.replace("{query}", &urlencoding::encode(query))
}

pub struct SystemCommandProvider;

impl SearchProvider for SystemCommandProvider {
    fn provider_id(&self) -> &'static str {
        "system"
    }

    fn source(&self) -> Option<SearchSource> {
        Some(SearchSource::System)
    }

    fn search(&self, query: &str, _context: &SearchContext<'_>) -> Vec<SearchResult> {
        if query.is_empty() {
            return Vec::new();
        }

        let mut results = system_command_results();
        if let Some(commands) = _context.custom_commands {
            results.extend(custom_command_results(commands, _context));
        }

        results
            .into_iter()
            .filter(|result| {
                matches_search_text(query, &result.title, &result.subtitle)
                    || result.source.to_lowercase().contains(query)
                    || pinyin_matches(query, &result.source)
            })
            .collect()
    }
}

pub(super) fn system_command_results() -> Vec<SearchResult> {
    vec![
        system_command("command-settings", "打开系统设置", "ms-settings:", 0.55),
        system_command("command-terminal", "打开终端", "terminal", 0.54),
        system_command("command-explorer", "打开文件管理器", "explorer", 0.53),
        system_command(
            "command-task-manager",
            "打开任务管理器",
            "task-manager",
            0.52,
        ),
        system_command(
            "command-control-panel",
            "打开控制面板",
            "control-panel",
            0.52,
        ),
        system_command(
            "command-index-options",
            "打开索引选项",
            "index-options",
            0.51,
        ),
        system_command("command-recycle-bin", "打开回收站", "recycle-bin", 0.51),
        system_command("command-lock", "锁屏", "lock", 0.52),
        system_command("command-logoff", "注销", "logoff", 0.46),
        system_command("command-sleep", "睡眠", "sleep", 0.46),
        system_command("command-hibernate", "休眠", "hibernate", 0.46),
        system_command("command-shutdown", "关机", "shutdown", 0.45),
        system_command("command-restart", "重启", "restart", 0.45),
        system_command(
            "command-restart-advanced",
            "重启到高级启动选项",
            "restart-advanced",
            0.44,
        ),
    ]
}

fn system_command(id: &str, title: &str, command: &str, score: f32) -> SearchResult {
    SearchResult {
        id: id.into(),
        title: title.into(),
        subtitle: command.into(),
        kind: ResultKind::Command,
        action: ActionKind::RunCommand,
        source: "系统命令".into(),
        score,
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    }
}

fn custom_command_results(
    commands: &[CustomCommand],
    context: &SearchContext<'_>,
) -> Vec<SearchResult> {
    commands
        .iter()
        .map(|command| custom_command_result(command, context))
        .collect()
}
