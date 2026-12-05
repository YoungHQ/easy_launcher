use super::providers::{web_search_result, web_search_template_entry_result};
use super::scoring::{
    compare_results, filter_excluded_results, matches_search_text, normalize_query, pinned_score,
};
use super::{
    current_utc_sort_time, custom_command_result, parse_todo_quick_entry_query,
    parse_web_search_template_direct_query, phrase_result, selection_mark_result,
    todo_matches_quick_entry_mode, todo_result, tool_result_to_search_result, ActionKind,
    ResultKind, SearchContext, SearchResult, SearchSource,
};
use crate::file_metadata::read_file_metadata;
use crate::storage::RecentItem;
use crate::tools::tool_results;
use std::path::Path;

pub(super) const MAX_QUICK_ENTRY_RECENT_RESULTS: usize = 8;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum QuickEntryCategory {
    Cmd,
    Phrase,
    Mark,
    Todo,
    Web,
    Tools,
    RecentApps,
    RecentFolders,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum QuickEntryRoute {
    Categories {
        filter: String,
    },
    Category {
        category: QuickEntryCategory,
        query: String,
    },
}

pub fn parse_quick_entry_query(query: &str, alias: &str) -> Option<QuickEntryRoute> {
    let alias = alias.trim();
    if alias.is_empty() {
        return None;
    }

    let trimmed = query.trim();
    if trimmed.is_empty() {
        return None;
    }

    let rest = trimmed.strip_prefix(alias)?.trim();
    if rest.is_empty() {
        return Some(QuickEntryRoute::Categories {
            filter: String::new(),
        });
    }

    let mut parts = rest.splitn(2, char::is_whitespace);
    let key = parts.next().unwrap_or_default().to_ascii_lowercase();
    let query = parts.next().unwrap_or_default().trim().to_string();

    if let Some(category) = QuickEntryCategory::from_key(&key) {
        return Some(QuickEntryRoute::Category { category, query });
    }

    Some(QuickEntryRoute::Categories {
        filter: rest.to_string(),
    })
}

pub fn quick_entry_results(
    route: &QuickEntryRoute,
    context: &SearchContext<'_>,
) -> Vec<SearchResult> {
    quick_entry_results_with_recents(route, context, &[])
}

pub fn quick_entry_results_with_recents(
    route: &QuickEntryRoute,
    context: &SearchContext<'_>,
    recent_items: &[RecentItem],
) -> Vec<SearchResult> {
    let mut results = match route {
        QuickEntryRoute::Categories { filter } => quick_entry_category_results(filter),
        QuickEntryRoute::Category { category, query } => match category {
            QuickEntryCategory::Cmd => quick_entry_custom_command_results(query, context),
            QuickEntryCategory::Phrase => quick_entry_phrase_results(query, context),
            QuickEntryCategory::Mark => quick_entry_mark_results(query, context),
            QuickEntryCategory::Todo => quick_entry_todo_results(query, context),
            QuickEntryCategory::Web => quick_entry_web_results(query, context),
            QuickEntryCategory::Tools => quick_entry_tool_results(query, context),
            QuickEntryCategory::RecentApps => {
                quick_entry_recent_app_results(query, context, recent_items)
            }
            QuickEntryCategory::RecentFolders => {
                quick_entry_recent_folder_results(query, context, recent_items)
            }
        },
    };

    filter_excluded_results(&mut results, context.exclusion_rules);
    results.sort_by(|left, right| compare_results(left, right));
    results
}

impl QuickEntryCategory {
    fn all() -> [Self; 8] {
        [
            Self::Cmd,
            Self::Phrase,
            Self::Mark,
            Self::Todo,
            Self::Web,
            Self::Tools,
            Self::RecentApps,
            Self::RecentFolders,
        ]
    }

    fn from_key(key: &str) -> Option<Self> {
        match key {
            "cmd" => Some(Self::Cmd),
            "text" | "phrase" => Some(Self::Phrase),
            "mark" => Some(Self::Mark),
            "todo" => Some(Self::Todo),
            "web" => Some(Self::Web),
            "tools" => Some(Self::Tools),
            "recent-apps" => Some(Self::RecentApps),
            "recent-folders" => Some(Self::RecentFolders),
            _ => None,
        }
    }

    fn key(self) -> &'static str {
        match self {
            Self::Cmd => "cmd",
            Self::Phrase => "text",
            Self::Mark => "mark",
            Self::Todo => "todo",
            Self::Web => "web",
            Self::Tools => "tools",
            Self::RecentApps => "recent-apps",
            Self::RecentFolders => "recent-folders",
        }
    }

    fn subtitle(self) -> &'static str {
        match self {
            Self::Cmd => "Commands · 自定义命令",
            Self::Phrase => "Phrases · 短语",
            Self::Mark => "Marks · 划词记录",
            Self::Todo => "Todos · 待办提醒",
            Self::Web => "Web Search · 网页搜索",
            Self::Tools => "Tools · 工具",
            Self::RecentApps => "Recent Apps · 最近应用",
            Self::RecentFolders => "Recent Folders · 最近文件夹",
        }
    }

    fn score(self) -> f32 {
        match self {
            Self::Cmd => 1.00,
            Self::Phrase => 0.99,
            Self::Mark => 0.94,
            Self::Todo => 0.93,
            Self::Web => 0.98,
            Self::Tools => 0.97,
            Self::RecentApps => 0.96,
            Self::RecentFolders => 0.95,
        }
    }

    fn matches_filter(self, filter: &str) -> bool {
        let filter = normalize_query(filter);
        filter.is_empty()
            || self.key().contains(&filter)
            || self.subtitle().to_lowercase().contains(&filter)
    }
}

fn quick_entry_category_results(filter: &str) -> Vec<SearchResult> {
    QuickEntryCategory::all()
        .into_iter()
        .filter(|category| category.matches_filter(filter))
        .map(|category| SearchResult {
            id: format!("quick-entry-category:{}", category.key()),
            title: category.key().into(),
            subtitle: category.subtitle().into(),
            kind: ResultKind::Command,
            action: ActionKind::RunCommand,
            source: "快捷入口".into(),
            score: category.score(),
            shortcut: Some("Enter".into()),
            file_metadata: None,
            icon_path: None,
        })
        .collect()
}

fn quick_entry_custom_command_results(
    query: &str,
    context: &SearchContext<'_>,
) -> Vec<SearchResult> {
    if !context.enabled_sources.contains(&SearchSource::System) {
        return Vec::new();
    }

    let Some(commands) = context.custom_commands else {
        return Vec::new();
    };

    let query = normalize_query(query);
    commands
        .iter()
        .filter(|command| {
            query.is_empty()
                || matches_search_text(&query, &command.name, &command.target)
                || command.command_type.to_lowercase().contains(&query)
        })
        .map(|command| custom_command_result(command, context))
        .collect()
}

fn quick_entry_phrase_results(query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
    if !context.enabled_sources.contains(&SearchSource::Phrase) {
        return Vec::new();
    }

    let Some(phrases) = context.phrases else {
        return Vec::new();
    };

    let query = normalize_query(query);
    phrases
        .iter()
        .filter(|phrase| matches_search_text(&query, &phrase.title, &phrase.text))
        .map(phrase_result)
        .collect()
}

fn quick_entry_mark_results(query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
    let Some(marks) = context.selection_marks else {
        return Vec::new();
    };

    let query = normalize_query(query);
    let total = marks.len();
    let mut results = marks
        .iter()
        .enumerate()
        .filter(|(_, mark)| query.is_empty() || mark.text.to_lowercase().contains(&query))
        .map(|(index, mark)| {
            let mut result = selection_mark_result(mark, total.saturating_sub(index));
            let pinned = pinned_score(context, &result);
            if pinned > 0.0 {
                result.score = pinned;
            }
            result
        })
        .collect::<Vec<_>>();
    results.sort_by(|left, right| {
        let left_pinned = pinned_score(context, left);
        let right_pinned = pinned_score(context, right);
        right_pinned
            .partial_cmp(&left_pinned)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| {
                right
                    .score
                    .partial_cmp(&left.score)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    });
    results
}

fn quick_entry_todo_results(query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
    let Some(todos) = context.todos else {
        return Vec::new();
    };

    let (mode, filter) = parse_todo_quick_entry_query(query);
    let filter = normalize_query(filter);
    let now = current_utc_sort_time();
    let total = todos.len();
    todos
        .iter()
        .enumerate()
        .filter(|(_, todo)| todo_matches_quick_entry_mode(todo, mode, &now))
        .filter(|(_, todo)| filter.is_empty() || todo.text.to_lowercase().contains(&filter))
        .map(|(index, todo)| todo_result(todo, &now, total.saturating_sub(index)))
        .collect()
}

fn quick_entry_web_results(query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
    if !context.enabled_sources.contains(&SearchSource::WebSearch) {
        return Vec::new();
    }

    let Some(templates) = context.web_search_templates else {
        return Vec::new();
    };

    let query = query.trim();
    if let Some((template, search_query)) = parse_web_search_template_direct_query(query, templates)
    {
        return vec![web_search_result(&template, &search_query, 0.9)];
    }

    let normalized_query = normalize_query(query);
    templates
        .iter()
        .filter(|template| {
            normalized_query.is_empty()
                || matches_search_text(&normalized_query, &template.keyword, &template.name)
                || template
                    .url_template
                    .to_lowercase()
                    .contains(&normalized_query)
        })
        .map(web_search_template_entry_result)
        .collect()
}

fn quick_entry_tool_results(query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
    if !context.enabled_sources.contains(&SearchSource::Tools) {
        return Vec::new();
    }

    let password_options = context.password_options.cloned().unwrap_or_default();
    let tool_query = if query.trim().is_empty() {
        "/"
    } else {
        query.trim()
    };

    tool_results(tool_query, &password_options, "/")
        .into_iter()
        .map(tool_result_to_search_result)
        .collect()
}

fn quick_entry_recent_app_results(
    query: &str,
    context: &SearchContext<'_>,
    recent_items: &[RecentItem],
) -> Vec<SearchResult> {
    if !context.enabled_sources.contains(&SearchSource::Apps) {
        return Vec::new();
    }

    let query = normalize_query(query);
    recent_items
        .iter()
        .filter(|item| is_recent_app_item(item))
        .filter(|item| matches_search_text(&query, &item.title, &item.target))
        .take(MAX_QUICK_ENTRY_RECENT_RESULTS)
        .enumerate()
        .map(|(index, item)| recent_app_result(item, index))
        .collect()
}

fn quick_entry_recent_folder_results(
    query: &str,
    context: &SearchContext<'_>,
    recent_items: &[RecentItem],
) -> Vec<SearchResult> {
    if !context.enabled_sources.contains(&SearchSource::Files) {
        return Vec::new();
    }

    let query = normalize_query(query);
    recent_items
        .iter()
        .filter(|item| is_recent_folder_item(item))
        .filter(|item| matches_search_text(&query, &item.title, &item.target))
        .take(MAX_QUICK_ENTRY_RECENT_RESULTS)
        .enumerate()
        .map(|(index, item)| recent_folder_result(item, index))
        .collect()
}

fn is_recent_app_item(item: &RecentItem) -> bool {
    item.kind == "app"
        && Path::new(&item.target)
            .extension()
            .and_then(|extension| extension.to_str())
            .is_some_and(|extension| {
                extension.eq_ignore_ascii_case("exe") || extension.eq_ignore_ascii_case("lnk")
            })
}

fn is_recent_folder_item(item: &RecentItem) -> bool {
    item.kind == "file" && Path::new(&item.target).is_dir()
}

fn recent_app_result(item: &RecentItem, index: usize) -> SearchResult {
    SearchResult {
        id: item.id.clone(),
        title: item.title.clone(),
        subtitle: item.target.clone(),
        kind: ResultKind::App,
        action: ActionKind::LaunchApp,
        source: "最近应用".into(),
        score: recent_entry_score(index, item.use_count),
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    }
}

fn recent_folder_result(item: &RecentItem, index: usize) -> SearchResult {
    SearchResult {
        id: item.id.clone(),
        title: item.title.clone(),
        subtitle: item.target.clone(),
        kind: ResultKind::File,
        action: ActionKind::OpenFile,
        source: "最近目录".into(),
        score: recent_entry_score(index, item.use_count),
        shortcut: Some("Enter".into()),
        file_metadata: Some(read_file_metadata(&item.target)),
        icon_path: None,
    }
}

fn recent_entry_score(index: usize, use_count: i64) -> f32 {
    0.86 - (index as f32 * 0.01) + (use_count.min(5) as f32 * 0.001)
}
