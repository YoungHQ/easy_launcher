use super::{ActionKeywordRoute, SearchSource};
use crate::storage::WebSearchTemplate;
use std::collections::HashSet;

pub fn parse_action_keyword_query(query: &str) -> ActionKeywordRoute {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return ActionKeywordRoute {
            query: String::new(),
            sources: None,
            keyword: None,
        };
    }

    if let Some(rest) = trimmed.strip_prefix('=') {
        return ActionKeywordRoute {
            query: rest.trim().to_string(),
            sources: Some(HashSet::from([SearchSource::Calculator])),
            keyword: Some("=".into()),
        };
    }

    let Some((keyword, rest)) = split_action_keyword(trimmed) else {
        return ActionKeywordRoute {
            query: trimmed.to_string(),
            sources: None,
            keyword: None,
        };
    };

    let normalized_keyword = keyword.to_lowercase();
    let Some(sources) = action_keyword_sources(&normalized_keyword) else {
        return ActionKeywordRoute {
            query: trimmed.to_string(),
            sources: None,
            keyword: None,
        };
    };

    ActionKeywordRoute {
        query: rest.trim().to_string(),
        sources: Some(sources),
        keyword: Some(normalized_keyword),
    }
}

pub(super) fn parse_web_search_template_query(
    query: &str,
    templates: &[WebSearchTemplate],
) -> Option<(WebSearchTemplate, String)> {
    let web_query = web_search_input_query(query);
    if web_query.is_empty() {
        return None;
    }

    let (keyword, rest) = split_action_keyword(web_query)?;
    let template = templates
        .iter()
        .find(|template| template.keyword.eq_ignore_ascii_case(keyword))?
        .clone();
    let search_query = rest.trim();
    if search_query.is_empty() {
        return None;
    }

    Some((template, search_query.to_string()))
}

pub(super) fn parse_web_search_template_direct_query(
    query: &str,
    templates: &[WebSearchTemplate],
) -> Option<(WebSearchTemplate, String)> {
    let query = query.trim();
    if query.is_empty() {
        return None;
    }

    let (keyword, rest) = split_action_keyword(query)?;
    let template = templates
        .iter()
        .find(|template| template.keyword.eq_ignore_ascii_case(keyword))?
        .clone();
    let search_query = rest.trim();
    if search_query.is_empty() {
        return None;
    }

    Some((template, search_query.to_string()))
}

fn web_search_input_query(query: &str) -> &str {
    web_search_input_query_with_route(query).0
}

pub(super) fn web_search_input_query_with_route(query: &str) -> (&str, bool) {
    let trimmed = query.trim();
    let Some((keyword, rest)) = split_action_keyword(trimmed) else {
        return (trimmed, false);
    };

    if matches!(keyword.to_lowercase().as_str(), "web" | "www") {
        (rest.trim(), true)
    } else {
        (trimmed, false)
    }
}

pub fn apply_action_keyword_route(
    enabled_sources: &HashSet<SearchSource>,
    route: &ActionKeywordRoute,
) -> HashSet<SearchSource> {
    let Some(route_sources) = route.sources.as_ref() else {
        return enabled_sources.clone();
    };

    enabled_sources
        .intersection(route_sources)
        .copied()
        .collect::<HashSet<_>>()
}

fn split_action_keyword(query: &str) -> Option<(&str, &str)> {
    if let Some((keyword, rest)) = query.split_once(':') {
        if !keyword.is_empty() && !keyword.contains(['\\', '/']) {
            return Some((keyword, rest));
        }
    }

    let mut parts = query.splitn(2, char::is_whitespace);
    let keyword = parts.next()?;
    let rest = parts.next()?;
    Some((keyword, rest))
}

fn action_keyword_sources(keyword: &str) -> Option<HashSet<SearchSource>> {
    let sources = match keyword {
        "app" | "apps" | "a" => [SearchSource::Apps].into_iter().collect(),
        "file" | "files" | "f" => [SearchSource::Files].into_iter().collect(),
        "cmd" | "command" | "commands" | "sys" | "system" => {
            [SearchSource::System].into_iter().collect()
        }
        "calc" | "calculator" => [SearchSource::Calculator].into_iter().collect(),
        "text" | "phrase" | "phrases" | "snippet" | "snippets" => {
            [SearchSource::Phrase].into_iter().collect()
        }
        "ai" | "gpt" => [SearchSource::Ai].into_iter().collect(),
        "web" | "www" => [SearchSource::WebSearch].into_iter().collect(),
        _ => return None,
    };

    Some(sources)
}
