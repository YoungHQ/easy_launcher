use crate::file_metadata::FileMetadata;
use crate::storage::{
    CustomCommand, ExclusionRule, Phrase, ResultAlias, SelectionMark, Todo, WebSearchTemplate,
};
use crate::tools::PasswordOptions;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub kind: ResultKind,
    pub action: ActionKind,
    pub source: String,
    pub score: f32,
    pub shortcut: Option<String>,
    pub file_metadata: Option<FileMetadata>,
    pub icon_path: Option<String>,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ResultKind {
    App,
    File,
    Command,
    Calculator,
    AiAction,
    WebSearch,
    Tool,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ActionKind {
    LaunchApp,
    OpenFile,
    RunCommand,
    CopyText,
    AiTranslate,
    AiSummarize,
    OpenUrl,
}

pub trait SearchProvider {
    fn search(&self, query: &str, context: &SearchContext<'_>) -> Vec<SearchResult>;
    fn source(&self) -> Option<SearchSource>;
    fn provider_id(&self) -> &'static str {
        "unknown"
    }
    fn provider_tier(&self) -> ProviderTier {
        ProviderTier::Fast
    }
}

#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq)]
pub enum SearchSource {
    Apps,
    Files,
    Calculator,
    System,
    Ai,
    Phrase,
    WebSearch,
    Tools,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ProviderTier {
    Fast,
    Slow,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ActionKeywordRoute {
    pub query: String,
    pub sources: Option<HashSet<SearchSource>>,
    pub keyword: Option<String>,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EverythingSearchOptions {
    pub full_path: bool,
    pub search_content: bool,
}

impl Default for EverythingSearchOptions {
    fn default() -> Self {
        Self {
            full_path: false,
            search_content: false,
        }
    }
}

pub struct SearchContext<'a> {
    pub recent_scores: Option<&'a HashMap<String, f32>>,
    pub query_selection_scores: Option<&'a HashMap<String, f32>>,
    pub pinned_scores: Option<&'a HashMap<String, f32>>,
    pub result_aliases: Option<&'a [ResultAlias]>,
    pub custom_commands: Option<&'a [CustomCommand]>,
    pub phrases: Option<&'a [Phrase]>,
    pub selection_marks: Option<&'a [SelectionMark]>,
    pub todos: Option<&'a [Todo]>,
    pub web_search_templates: Option<&'a [WebSearchTemplate]>,
    pub password_options: Option<&'a PasswordOptions>,
    pub exclusion_rules: Option<&'a [ExclusionRule]>,
    pub source_weights: Option<&'a HashMap<SearchSource, f32>>,
    pub enabled_sources: &'a HashSet<SearchSource>,
    pub everything_options: Option<&'a EverythingSearchOptions>,
}

#[derive(Clone)]
pub struct CachedSearchResults {
    pub results: Vec<SearchResult>,
    pub complete: bool,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchExecution {
    pub results: Vec<SearchResult>,
    pub diagnostics: SearchDiagnostics,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchDiagnostics {
    pub total_duration_ms: u128,
    pub provider_timings: Vec<ProviderTiming>,
    pub stage_timings: Vec<StageTiming>,
    pub result_count: usize,
    pub query_length: usize,
    pub cache_hit: bool,
    pub cancelled: bool,
    pub tier: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderTiming {
    pub provider: String,
    pub source: Option<String>,
    pub tier: String,
    pub duration_ms: u128,
    pub result_count: usize,
    pub skipped: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StageTiming {
    pub stage: String,
    pub duration_ms: u128,
    pub item_count: usize,
}
