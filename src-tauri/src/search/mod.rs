#[cfg(test)]
use crate::everything::EverythingStatus;

mod action_keywords;
mod cache;
mod calculator;
mod core;
mod diagnostics;
mod everything;
mod providers;
mod quick_entry;
mod result_helpers;
mod scoring;
#[cfg(test)]
mod tests;
mod types;

pub use action_keywords::{apply_action_keyword_route, parse_action_keyword_query};
use action_keywords::{
    parse_web_search_template_direct_query, parse_web_search_template_query,
    web_search_input_query_with_route,
};
pub use cache::SearchResultCache;
pub use core::{merge_ranked_results, SearchCore};
#[cfg(any(debug_assertions, test))]
#[allow(unused_imports)]
pub use diagnostics::format_search_diagnostics;
pub use diagnostics::{cached_search_diagnostics, log_search_diagnostics};
#[cfg(test)]
use everything::{
    direct_path_results, everything_directory_search_query, everything_http_search_query,
    everything_results, everything_search_query, everything_unavailable_result_from_status,
    filter_everything_directory_results, is_file_query_too_short, normalize_env_path,
    parse_directory_search_query, should_search_everything_folder_supplement,
    should_search_everything_path_supplement, DirectorySearchQuery,
    EVERYTHING_GENERAL_SEARCH_LIMIT, EVERYTHING_PATH_ONLY_FILE_LIMIT,
};
pub use providers::default_search_core;
#[cfg(test)]
use providers::{
    app_entry_matches, expand_web_search_url, system_command_results, PhraseProvider,
    SystemCommandProvider, ToolProvider, WebSearchProvider,
};
#[cfg(test)]
use quick_entry::MAX_QUICK_ENTRY_RECENT_RESULTS;
pub use quick_entry::{
    parse_quick_entry_query, quick_entry_results, quick_entry_results_with_recents,
    QuickEntryCategory, QuickEntryRoute,
};
use result_helpers::{
    current_utc_sort_time, custom_command_result, parse_todo_quick_entry_query, phrase_result,
    selection_mark_result, todo_matches_quick_entry_mode, todo_result,
    tool_result_to_search_result,
};
#[allow(unused_imports)]
pub use scoring::{dedupe_results, match_score};
#[cfg(test)]
pub use scoring::{fuzzy_match, matches_search_text};
#[cfg(test)]
use std::env;
#[cfg(test)]
use std::fs;
#[cfg(test)]
use std::path::PathBuf;
pub use types::{
    ActionKeywordRoute, ActionKind, CachedSearchResults, EverythingSearchOptions, ProviderTier,
    ProviderTiming, ResultKind, SearchContext, SearchDiagnostics, SearchExecution, SearchProvider,
    SearchResult, SearchSource, StageTiming,
};
