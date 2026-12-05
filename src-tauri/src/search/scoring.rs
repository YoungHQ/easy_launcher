use super::{ActionKind, ResultKind, SearchContext, SearchResult, SearchSource};
use crate::pinyin_search::{pinyin_match_score, pinyin_matches};
use crate::storage::{ExclusionRule, ResultAlias};
use std::cmp::Ordering;
use std::collections::HashSet;

pub fn dedupe_results(results: Vec<SearchResult>) -> Vec<SearchResult> {
    let mut seen = HashSet::new();
    let mut deduped = Vec::new();

    for result in results {
        let key = dedupe_key(&result);
        if seen.insert(key) {
            deduped.push(result);
        }
    }

    deduped
}

pub fn match_score(query: &str, title: &str, subtitle: &str) -> f32 {
    let query = normalize_query(query);
    if query.is_empty() {
        return 0.0;
    }

    let title = title.to_lowercase();
    let subtitle = subtitle.to_lowercase();

    title_match_score(&query, &title).max(subtitle_match_score(&query, &subtitle))
}

fn title_match_score(query: &str, title: &str) -> f32 {
    if title == query {
        0.50
    } else if title.starts_with(query) {
        0.42
    } else if let Some(score) = multi_word_match_score(query, title) {
        score
    } else if word_starts_with(title, query) {
        0.36
    } else if title.contains(query) {
        0.31
    } else if abbreviation_matches(query, title) {
        0.28
    } else if let Some(score) = ordered_char_score(query, title) {
        score
    } else if pinyin_matches(query, title) {
        pinyin_match_score(query, title)
    } else {
        0.0
    }
}

fn subtitle_match_score(query: &str, subtitle: &str) -> f32 {
    let file_name = subtitle.rsplit(['\\', '/']).next().unwrap_or(subtitle);

    if file_name == query {
        0.24
    } else if file_name.starts_with(query) {
        0.20
    } else if let Some(score) = multi_word_match_score(query, file_name) {
        score * 0.55
    } else if word_starts_with(file_name, query) {
        0.16
    } else if file_name.contains(query) {
        0.13
    } else if path_segment_starts_with(subtitle, query) {
        0.11
    } else if subtitle.contains(query) {
        0.08
    } else if pinyin_matches(query, subtitle) {
        pinyin_match_score(query, subtitle) * 0.5
    } else {
        0.0
    }
}

pub fn matches_search_text(query: &str, title: &str, subtitle: &str) -> bool {
    query.is_empty()
        || title.to_lowercase().contains(query)
        || subtitle.to_lowercase().contains(query)
        || multi_word_match_score(query, &title.to_lowercase()).is_some()
        || compact_matches(query, title)
        || fuzzy_match(query, title)
        || pinyin_matches(query, title)
        || pinyin_matches(query, subtitle)
}

pub(super) fn compare_results(left: &SearchResult, right: &SearchResult) -> Ordering {
    right
        .score
        .partial_cmp(&left.score)
        .unwrap_or(Ordering::Equal)
        .then_with(|| left.title.to_lowercase().cmp(&right.title.to_lowercase()))
        .then_with(|| left.id.cmp(&right.id))
}

pub(super) fn source_weight(context: &SearchContext<'_>, result: &SearchResult) -> f32 {
    context
        .source_weights
        .and_then(|weights| weights.get(&result_source(result)))
        .copied()
        .unwrap_or(1.0)
}

pub(super) fn query_selection_score(context: &SearchContext<'_>, result: &SearchResult) -> f32 {
    context
        .query_selection_scores
        .and_then(|scores| scores.get(&result.id))
        .copied()
        .unwrap_or(0.0)
}

pub(super) fn pinned_score(context: &SearchContext<'_>, result: &SearchResult) -> f32 {
    context
        .pinned_scores
        .and_then(|scores| scores.get(&result.id))
        .copied()
        .unwrap_or(0.0)
}

pub(super) fn alias_boost(query: &str, context: &SearchContext<'_>, result: &SearchResult) -> f32 {
    let Some(aliases) = context.result_aliases else {
        return 0.0;
    };
    let query = normalize_query(query);
    if query.is_empty() {
        return 0.0;
    }

    aliases
        .iter()
        .filter(|alias| alias.result_id == result.id)
        .map(|alias| alias_match_boost(&query, &alias.normalized_alias))
        .fold(0.0, f32::max)
}

fn alias_match_boost(query: &str, alias: &str) -> f32 {
    if alias == query {
        0.95
    } else if alias.starts_with(query) {
        0.45
    } else {
        0.0
    }
}

pub(super) fn result_source(result: &SearchResult) -> SearchSource {
    if result.id.starts_with("phrase:") {
        return SearchSource::Phrase;
    }

    match result.kind {
        ResultKind::App => SearchSource::Apps,
        ResultKind::File => SearchSource::Files,
        ResultKind::Command => SearchSource::System,
        ResultKind::Calculator => SearchSource::Calculator,
        ResultKind::AiAction => SearchSource::Ai,
        ResultKind::WebSearch => SearchSource::WebSearch,
        ResultKind::Tool => SearchSource::Tools,
    }
}

pub(super) fn alias_results(query: &str, context: &SearchContext<'_>) -> Vec<SearchResult> {
    let Some(aliases) = context.result_aliases else {
        return Vec::new();
    };
    let query = normalize_query(query);
    if query.is_empty() {
        return Vec::new();
    }

    aliases
        .iter()
        .filter(|alias| alias_match_boost(&query, &alias.normalized_alias) > 0.0)
        .filter_map(alias_result)
        .filter(|result| context.enabled_sources.contains(&result_source(result)))
        .collect()
}

fn alias_result(alias: &ResultAlias) -> Option<SearchResult> {
    let kind = result_kind_from_storage_kind(&alias.kind)?;
    let action = default_action_for_alias(alias, &kind);
    Some(SearchResult {
        id: alias.result_id.clone(),
        title: alias.title.clone(),
        subtitle: alias.target.clone(),
        kind,
        action,
        source: format!("Alias · {}", alias.alias),
        score: 0.62,
        shortcut: Some("Enter".into()),
        file_metadata: None,
        icon_path: None,
    })
}

fn result_kind_from_storage_kind(kind: &str) -> Option<ResultKind> {
    match kind {
        "app" => Some(ResultKind::App),
        "file" => Some(ResultKind::File),
        "command" => Some(ResultKind::Command),
        "calculator" => Some(ResultKind::Calculator),
        "aiAction" | "ai-action" => Some(ResultKind::AiAction),
        "webSearch" | "web-search" => Some(ResultKind::WebSearch),
        "tool" => Some(ResultKind::Tool),
        _ => None,
    }
}

fn default_action_for_kind(kind: ResultKind) -> ActionKind {
    match kind {
        ResultKind::App => ActionKind::LaunchApp,
        ResultKind::File => ActionKind::OpenFile,
        ResultKind::Command => ActionKind::RunCommand,
        ResultKind::Calculator | ResultKind::Tool => ActionKind::CopyText,
        ResultKind::AiAction => ActionKind::AiTranslate,
        ResultKind::WebSearch => ActionKind::OpenUrl,
    }
}

fn default_action_for_alias(alias: &ResultAlias, kind: &ResultKind) -> ActionKind {
    if alias.result_id.starts_with("phrase:") {
        return ActionKind::CopyText;
    }

    default_action_for_kind(kind.clone())
}

pub(super) fn filter_excluded_results(
    results: &mut Vec<SearchResult>,
    rules: Option<&[ExclusionRule]>,
) {
    let Some(rules) = rules else {
        return;
    };

    results.retain(|result| !is_result_excluded(result, rules));
}

pub(super) fn is_result_excluded(result: &SearchResult, rules: &[ExclusionRule]) -> bool {
    if !matches!(result.kind, ResultKind::App | ResultKind::File) {
        return false;
    }

    rules.iter().any(|rule| match rule.match_type.as_str() {
        "id" | "result_id" => rule.pattern.eq_ignore_ascii_case(&result.id),
        "prefix" => {
            let pattern = normalize_path_match_text(&rule.pattern);
            let subtitle = normalize_path_match_text(&result.subtitle);
            let metadata_path = result
                .file_metadata
                .as_ref()
                .map(|metadata| normalize_path_match_text(&metadata.full_path));

            path_prefix_matches(&pattern, &subtitle)
                || metadata_path
                    .as_deref()
                    .is_some_and(|path| path_prefix_matches(&pattern, path))
        }
        "glob" => {
            let pattern = normalize_path_match_text(&rule.pattern);
            let subtitle = normalize_path_match_text(&result.subtitle);
            let metadata_path = result
                .file_metadata
                .as_ref()
                .map(|metadata| normalize_path_match_text(&metadata.full_path));

            wildcard_match(&pattern, &subtitle)
                || metadata_path
                    .as_deref()
                    .is_some_and(|path| wildcard_match(&pattern, path))
        }
        "path_pattern" => {
            let pattern = normalize_path_match_text(&rule.pattern);
            let subtitle = normalize_path_match_text(&result.subtitle);
            let metadata_path = result
                .file_metadata
                .as_ref()
                .map(|metadata| normalize_path_match_text(&metadata.full_path));

            if pattern.contains(['*', '?']) {
                wildcard_match(&pattern, &subtitle)
                    || metadata_path
                        .as_deref()
                        .is_some_and(|path| wildcard_match(&pattern, path))
            } else {
                path_prefix_matches(&pattern, &subtitle)
                    || metadata_path
                        .as_deref()
                        .is_some_and(|path| path_prefix_matches(&pattern, path))
            }
        }
        _ => false,
    })
}

pub(super) fn normalize_path_match_text(value: &str) -> String {
    value.trim().replace('/', "\\").to_lowercase()
}

fn path_prefix_matches(pattern: &str, path: &str) -> bool {
    let pattern = pattern.trim_end_matches('\\');
    if pattern.is_empty() {
        return false;
    }

    path == pattern || path.starts_with(&format!("{pattern}\\"))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum WildcardToken {
    AnySequence,
    AnyChar,
    Literal(char),
}

pub(super) fn wildcard_match(pattern: &str, text: &str) -> bool {
    let pattern = wildcard_tokens(pattern);
    let text = text.chars().collect::<Vec<_>>();
    let (mut pattern_index, mut text_index) = (0, 0);
    let mut star_index = None;
    let mut star_text_index = 0;

    while text_index < text.len() {
        if pattern_index < pattern.len()
            && wildcard_token_matches(pattern[pattern_index], text[text_index])
        {
            pattern_index += 1;
            text_index += 1;
        } else if pattern_index < pattern.len()
            && pattern[pattern_index] == WildcardToken::AnySequence
        {
            star_index = Some(pattern_index);
            pattern_index += 1;
            star_text_index = text_index;
        } else if let Some(star) = star_index {
            pattern_index = star + 1;
            star_text_index += 1;
            text_index = star_text_index;
        } else {
            return false;
        }
    }

    while pattern_index < pattern.len() && pattern[pattern_index] == WildcardToken::AnySequence {
        pattern_index += 1;
    }

    pattern_index == pattern.len()
}

fn wildcard_tokens(pattern: &str) -> Vec<WildcardToken> {
    let chars = pattern.chars().collect::<Vec<_>>();
    let mut tokens = Vec::with_capacity(chars.len());
    let mut index = 0;
    while index < chars.len() {
        if chars.get(index) == Some(&'[')
            && chars.get(index + 2) == Some(&']')
            && matches!(chars.get(index + 1), Some('*' | '?'))
        {
            tokens.push(WildcardToken::Literal(chars[index + 1]));
            index += 3;
            continue;
        }

        tokens.push(match chars[index] {
            '*' => WildcardToken::AnySequence,
            '?' => WildcardToken::AnyChar,
            character => WildcardToken::Literal(character),
        });
        index += 1;
    }
    tokens
}

fn wildcard_token_matches(token: WildcardToken, character: char) -> bool {
    match token {
        WildcardToken::AnySequence => false,
        WildcardToken::AnyChar => true,
        WildcardToken::Literal(literal) => literal == character,
    }
}

pub fn fuzzy_match(query: &str, text: &str) -> bool {
    ordered_char_score(query, &text.to_lowercase()).is_some()
}

pub(super) fn ordered_char_score(query: &str, text: &str) -> Option<f32> {
    if query.is_empty() {
        return Some(0.0);
    }

    let query_chars = query.chars().collect::<Vec<_>>();
    let mut query_index = 0;
    let mut last_match_index: Option<usize> = None;
    let mut contiguous_matches = 0;
    let mut best_contiguous_run = 0;

    for (text_index, character) in text.chars().enumerate() {
        if query_chars.get(query_index).copied() == Some(character) {
            if last_match_index.is_some_and(|last| last + 1 == text_index) {
                contiguous_matches += 1;
            } else {
                contiguous_matches = 1;
            }
            best_contiguous_run = best_contiguous_run.max(contiguous_matches);
            last_match_index = Some(text_index);
            query_index += 1;

            if query_index == query_chars.len() {
                return Some(if best_contiguous_run == query_chars.len() {
                    0.22
                } else {
                    0.14
                });
            }
        }
    }

    None
}

fn abbreviation_matches(query: &str, text: &str) -> bool {
    let abbreviation = text
        .split(|character: char| !character.is_ascii_alphanumeric())
        .filter(|part| !part.is_empty())
        .filter_map(|part| part.chars().next())
        .collect::<String>();

    !abbreviation.is_empty() && abbreviation.starts_with(query)
}

pub(super) fn matches_alias(query: &str, alias: &str) -> bool {
    query.is_empty()
        || alias.contains(query)
        || compact_query(query).is_some_and(|compact| alias.contains(&compact))
        || ordered_char_score(query, alias).is_some()
}

pub(super) fn alias_match_score(query: &str, alias: &str) -> f32 {
    if query.is_empty() || alias.is_empty() {
        return 0.0;
    }

    if alias == query {
        0.18
    } else if alias.starts_with(query) {
        0.14
    } else if compact_query(query).is_some_and(|compact| alias == compact) {
        0.18
    } else if compact_query(query).is_some_and(|compact| alias.starts_with(&compact)) {
        0.14
    } else if alias.contains(query) {
        0.10
    } else {
        ordered_char_score(query, alias)
            .map(|score| score * 0.5)
            .unwrap_or(0.0)
    }
}

pub(super) fn app_source_boost(source: &str) -> f32 {
    match source {
        "开始菜单" | "公共开始菜单" => 0.04,
        "桌面" | "公共桌面" => 0.03,
        "WindowsApps" => 0.02,
        _ => 0.0,
    }
}

pub(super) fn multi_word_match_score(query: &str, text: &str) -> Option<f32> {
    let tokens = query_tokens(query);
    if tokens.len() < 2 {
        return None;
    }

    let mut score = 0.0_f32;
    for token in tokens {
        if text.split_whitespace().any(|part| part.starts_with(token)) {
            score += 0.08;
        } else if text.contains(token) {
            score += 0.05;
        } else if ordered_char_score(token, text).is_some() {
            score += 0.03;
        } else {
            return None;
        }
    }

    Some((0.24 + score).min(0.40))
}

pub(super) fn compact_matches(query: &str, text: &str) -> bool {
    let Some(query) = compact_query(query) else {
        return false;
    };
    let Some(text) = compact_query(text) else {
        return false;
    };

    text.contains(&query)
}

pub(super) fn compact_query(text: &str) -> Option<String> {
    let compact = text
        .chars()
        .filter(|character| character.is_ascii_alphanumeric())
        .flat_map(|character| character.to_lowercase())
        .collect::<String>();

    if compact.is_empty() {
        None
    } else {
        Some(compact)
    }
}

fn query_tokens(query: &str) -> Vec<&str> {
    query
        .split_whitespace()
        .filter(|token| !token.is_empty())
        .collect()
}

fn word_starts_with(text: &str, query: &str) -> bool {
    text.split(|character: char| !character.is_ascii_alphanumeric())
        .any(|part| part.starts_with(query))
}

pub(super) fn path_segment_starts_with(path: &str, query: &str) -> bool {
    path.split(['\\', '/'])
        .any(|segment| segment.starts_with(query))
}

pub(super) fn normalize_query(query: &str) -> String {
    query.trim().to_lowercase()
}

fn dedupe_key(result: &SearchResult) -> String {
    if result.subtitle.is_empty() {
        result.id.to_lowercase()
    } else {
        format!(
            "{:?}:{}",
            result.kind_name(),
            result.subtitle.to_lowercase()
        )
    }
}

impl SearchResult {
    fn kind_name(&self) -> &'static str {
        match self.kind {
            ResultKind::App => "app",
            ResultKind::File => "file",
            ResultKind::Command => "command",
            ResultKind::Calculator => "calculator",
            ResultKind::AiAction => "ai-action",
            ResultKind::WebSearch => "web-search",
            ResultKind::Tool => "tool",
        }
    }
}
